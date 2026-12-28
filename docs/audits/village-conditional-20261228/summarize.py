"""Recompute paired time, memory and idle comparisons from sanitized samples."""
import csv
import json
import math
import statistics
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
MIB = 1024 ** 2
median = statistics.median
idle_windows = {'before': (150, 850), 'five': (4200, 5000), 'ten': (9800, 10600),
                'twelve': (12000, 13000), 'late': (16200, 17200)}


def memory(values, key, samples, begin, end):
    block = [sample for sample in samples if begin <= sample[0] < end]
    if not block:
        raise ValueError((values['run'], key, begin, end))
    values[key + '_n'] = len(block)
    for suffix, low, high in [('_app', 1, 2), ('_web', 2, 5), ('_total', 1, 5)]:
        values[key + suffix] = median(sum(s[low:high]) for s in block) / MIB
    values[key + '_content'] = median(s[5] for s in block)


def analyze(row):
    name, ts, samples = row['name'], row['times'], row['memory']
    idle = name[1] == 'I'
    assert row['enabled'] == (name[0] != 'B') and row['eligible'] == (name[0] != 'F')
    assert not row['error'] and not ts['authFallback'], name
    assert all(len(s) == 6 and min(s) >= 0 for s in samples), name
    assert all(a[0] < b[0] for a,b in zip(samples, samples[1:])), name
    def first(k):
        return ts[k][0] if ts[k] else None
    record = dict(run=name, mount_ms=first('mount'), doc_ms=first('document'),
                  load_ms=first('loaded'), unmount_ms=first('unmount'))
    if idle:
        assert row['routes'] == ['index'] and not row['touches'] and not row['frames'], name
        assert len(ts['mount']) == len(ts['unmount']) == int(name.startswith('P')), name
        assert not any(ts[k] for k in ['connected', 'ready', 'painted', 'guestRequest', 'foregroundDoc']), name
        for key, (begin, end) in idle_windows.items():
            memory(record, key, samples, begin, end)
    else:
        assert row['routes'] == ['index', 'village', 'library', 'village'], name
        # Native snapshots are saved asynchronously. Only the three touch
        # starts are used. A missing final release cannot shift any start.
        assert [phase for phase,t in row['touches']] in ([0,1] * 3, [0,1,0,1,0]), name
        assert len(ts['press']) == 3, name
        assert row['sameView'] and row['feedCount'] == [1,1], name
        record['end_events'] = sum(phase == 1 for phase,t in row['touches'])
        touch, library, back = [t for phase,t in row['touches'] if phase == 0]
        first_frame, return_frame = row['frames']
        assert touch < first_frame < library < back < return_frame, name
        assert all(t >= touch for k in ['ready','connected','guestRequest','painted'] for t in ts[k]), name
        record.update(tap_ms=touch, library_ms=library, back_ms=back,
                      first_frame_ms=first_frame, return_frame_ms=return_frame,
                      first_ms=first_frame-touch, return_ms=return_frame-back,
                      route_ms=ts['route'][1]-touch, doc_from_tap_ms=first('document')-touch,
                      ready_from_tap_ms=first('ready')-touch, connected_from_tap_ms=first('connected')-touch,
                      ready_to_connected_ms=first('connected')-first('ready'),
                      connected_to_frame_ms=first_frame-first('connected'),
                      mounted_early=int(first('mount')<touch),
                      doc_early=int(first('document')<touch),
                      load_early=int(first('loaded')<touch),
                      same_view=int(row['sameView']), requests_first=row['feedCount'][0],
                      requests_back=row['feedCount'][1])
        memory(record, 'pre', samples, touch-800, touch)
        memory(record, 'shown', samples, first_frame+250, first_frame+1050)
        memory(record, 'away', samples, back-800, back)
        memory(record, 'back', samples, return_frame+250, return_frame+1050)
    record.update(peak_total=max(sum(s[1:5]) for s in samples)/MIB, samples=len(samples))
    return record


def compare(a, b):
    result = {}
    assert len(a) == len(b) > 0
    for key in a[0]:
        if key == 'run' or any(x[key] is None for x in a+b):
            continue
        u, v = [x[key] for x in a], [x[key] for x in b]
        d = [y-x for x,y in zip(u,v)]
        rank = math.ceil(.9*len(u))-1
        result[key] = dict(off=median(u), on=median(v), delta=median(v)-median(u),
                           pair_delta=median(d), lower=sum(i<0 for i in d), higher=sum(i>0 for i in d),
                           p90_off=sorted(u)[rank], p90_on=sorted(v)[rank])
    return result


def summarize(rows):
    by = {p: [] for p in ['B','P','BI','PI','FI']}
    visits, idle, intervals = [], [], []
    for row in rows:
        rec = analyze(row)
        prefix = rec['run'][:-2]
        by[prefix].append(rec)
        (idle if len(prefix)==2 else visits).append(rec)
        intervals.extend(b[0]-a[0] for a,b in zip(row['memory'], row['memory'][1:]))
    for p, records in by.items():
        assert [r['run'] for r in records] == [p+f'{i:02}' for i in range(1, 11 if len(p)==1 else 6)]
    report = dict(count=len(rows), samples=sum(len(r['memory']) for r in rows),
                  gap_ms=median(intervals), max_gap_ms=max(intervals),
                  exits=sum(len(r.get('exitedDuringRead', [])) for r in rows),
                  visit=compare(by['B'], by['P']), idle=compare(by['BI'], by['PI']),
                  no_history=compare(by['BI'], by['FI']))
    report['missing_final_release'] = [r['run'] for r in visits if r['end_events'] != 3]
    report['warm'] = dict(before_tap={k: sum(r[k] for r in by['P'])
                                     for k in ['mounted_early','doc_early','load_early']},
                          mount_ms=median(r['mount_ms'] for r in by['PI']),
                          expiry_ms=median(r['unmount_ms'] for r in by['PI']),
                          lifetime_ms=median(r['unmount_ms']-r['mount_ms'] for r in by['PI']))
    return visits, idle, report


def export_csv(target, records):
    with target.open('w', newline='', encoding='utf-8-sig') as f:
        writer = csv.DictWriter(f, fieldnames=list(records[0]))
        writer.writeheader()
        for row in records:
            writer.writerow({k: round(v, 6) if isinstance(v,float) else v for k,v in row.items()})


if __name__ == '__main__':
    rows = json.loads((BASE/'results.json').read_text())['rows']
    visits, idle, result = summarize(rows)
    if '--export' in sys.argv:
        export_csv(BASE/'trials.csv', visits)
        export_csv(BASE/'idle.csv', idle)
        (BASE/'summary.json').write_text(json.dumps(result, indent=2)+'\n')
    for k in ['count','samples','gap_ms','max_gap_ms','exits','missing_final_release','warm']:
        print(k, result[k])
    for group, cols in [('visit',['tap_ms','first_ms','return_ms','first_frame_ms','pre_total','shown_total',
                                   'away_total','back_total','peak_total']),
                        ('idle',['before_total','five_total','ten_total','twelve_total','late_total']),
                        ('no_history',['before_total','five_total','ten_total','twelve_total','late_total'])]:
        print(group,'off / on / delta / median paired delta / #lower / #higher / off P90 / on P90')
        for col in cols:
            print(col, *(round(n,3) for n in result[group][col].values()))
