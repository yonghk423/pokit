"""Run on macOS against a dedicated booted simulator. See README for set-up."""
import ctypes
import json
import sys
import threading
import time
from pathlib import Path

lib = ctypes.CDLL('/usr/lib/libproc.dylib', use_errno=True)


def children(parent):
    ids = (ctypes.c_int * 1800)()
    count = lib.proc_listchildpids(parent, ids, ctypes.sizeof(ids))
    assert 0 < count < len(ids)
    return ids[:count]


def basename(pid):
    buf = ctypes.create_string_buffer(4096)
    if lib.proc_pidpath(pid, buf, len(buf)) <= 0:
        return ''
    return buf.value.decode(errors='replace').split('/')[-1]


def footprint(pid):
    # rusage_info_v0 starts with a 16-byte UUID, then seven 64-bit
    # counters before ri_phys_footprint. This field is in bytes.
    buf = (ctypes.c_uint64 * 12)()
    if lib.proc_pid_rusage(pid, 0, ctypes.byref(buf)):
        return None
    return buf[9]


def watch(parent, path, stop):
    with path.open('x') as out:
        while not stop.is_set():
            start = time.time()
            names = {pid: basename(pid) for pid in children(parent)}
            record = {pid: (v, footprint(pid)) for pid, v in names.items()
                      if v == 'VTab' or v.startswith('com.apple.WebKit.')}
            print(json.dumps([round(start*1000), record]), file=out, flush=True)
            stop.wait(max(.005, .1 - (time.time() - start)))


def plan():
    return [key + f'{i:02}' for i in range(1, 11)
            for key in ('BP' if i % 2 else 'PB')]


def collect(folder, runner, app):
    assert (runner/'progress').read_text() == 'waiting'
    runs = plan()
    (runner/'plan').write_text(' '.join(runs))
    for run in runs:
        start = time.monotonic()
        seen = False
        dst = folder/(run + '.trial')
        while time.monotonic() - start < 135:
            time.sleep(.06)
            try:
                name, pid, born = (app/'launch').read_text().split()
                if name != run:
                    if seen or (folder/(run+'.incomplete')).exists():
                        break
                    continue
                data = json.loads((app/(run+'.json')).read_text())
                assert data['name'] == run
                touches = json.loads((app/'touches.json').read_text())
                shown = [e[2][1] for e in data['events'] if e[0] == 'shown']
                if shown and not seen:
                    (runner/(run+'.shown')).touch()
                    seen = True
                if touches and touches[0][1] > float(born):
                    data.update(pid=int(pid), born=float(born), touches=touches)
                    (folder/(run+'.incomplete')).write_text(json.dumps(data))
                    if len(shown) == 2 and len(touches) == 6:
                        dst.write_text(json.dumps(data))
                        break
            except (FileNotFoundError, ValueError):
                continue
        print(run, 'saved' if dst.exists() else 'incomplete', flush=True)
    while (runner/'progress').read_text() != 'waiting':
        time.sleep(.1)
    (runner/'plan').write_text('end')


if __name__ == '__main__':
    parent, runner, app, folder = sys.argv[1:]
    assert basename(int(parent)) == 'launchd_sim'
    output = Path(folder)
    output.mkdir(parents=True, exist_ok=False)
    stop = threading.Event()
    t = threading.Thread(target=watch, args=(int(parent), output/'mainmem', stop))
    t.start()
    try:
        collect(output, Path(runner)/'Documents', Path(app)/'Documents')
    finally:
        stop.set()
        t.join()
