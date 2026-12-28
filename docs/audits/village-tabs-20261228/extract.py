"""Remove process IDs, document identifiers, and absolute times. No trial trimming."""
import json
import sys
from pathlib import Path
from capture import plan


def extract(trial, stream):
    raw = json.loads(trial.read_text())
    assert raw['dev'] is False
    events = raw['events']
    touch = raw['touches']
    assert [e[0] for e in touch] == [0, 1, 0, 1, 0, 1]
    start = touch[0][1]
    def dt(t):
        return round(t - start, 3)
    def times(key):
        return [dt(t) for k, t, _ in events if k == key]
    def values(key):
        return [v for k, _, v in events if k == key]
    frames = values('shown')
    doc, = values('mount')
    assert all(f[3] == doc for f in frames)
    assert values('painted') == [doc] and not times('unmount')
    assert not times('authFallback')
    assert [e[0] for e in values('press')] == ['village', 'library', 'village']
    assert values('route') == ['index', 'village', 'library', 'village']
    assert all(s[0] != 'error' for s in values('state'))
    result = {
        'name': raw['name'],
        'touches': [[dt(t), x, y] for _, t, x, y in touch],
        'times': {key: times(key) for key in
                  ['home', 'preload', 'mount', 'in', 'press', 'route', 'doc',
                   'guestRequest', 'ready', 'connected', 'painted', 'inspect', 'shown']},
        'frames': [dt(f[1]) for f in frames],
        'feedCount': [f[2] for f in frames],
        'sameView': True,
        'memory': []
    }
    for time, group in stream:
        if not result['times']['home'][0] <= dt(time) <= result['frames'][1] + 1100:
            continue
        if str(raw['pid']) not in group:
            raise ValueError(('missing app', raw['name'], dt(time)))
        by_kind = [0, 0, 0, 0]
        count = 0
        for pid, (kind, size) in group.items():
            index = ['VTab', 'com.apple.WebKit.WebContent', 'com.apple.WebKit.GPU',
                     'com.apple.WebKit.Networking'].index(kind)
            if index == 0:
                assert int(pid) == raw['pid']
            if index == 1:
                count += 1
            if size is None:
                raise ValueError(('missing footprint', raw['name'], dt(time), kind))
            by_kind[index] += size
        result['memory'].append([dt(time), *by_kind, count])
    return result


if __name__ == '__main__':
    folder, output = map(Path, sys.argv[1:3])
    stream = [json.loads(s) for s in (folder/'mainmem').read_text().splitlines()]
    rows = []
    runs = plan()
    if len(sys.argv) > 3:
        runs = runs[:int(sys.argv[3])]
    for run in runs:
        rows.append(extract(folder/(run+'.trial'), stream))
    output.write_text('{\n"rows":[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + '\n]}\n')
