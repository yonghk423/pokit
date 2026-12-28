"""Drive just the instrumented app on a dedicated Simulator. See METHOD.md."""
import sys
import json
import threading
import time
import importlib.util
from pathlib import Path

source = Path(__file__).resolve().parent.parent/'village-tabs-20261228'/'capture.py'
spec = importlib.util.spec_from_file_location('footprints', source)
mem = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mem)


def plan():
    visit = [s+f'{i:02}' for i in range(1,11) for s in ('BP' if i%2 else 'PB')]
    idle = [s+'I'+f'{i:02}' for i,seq in enumerate(('BPF','PFB','FBP','FPB','PBF'),1) for s in seq]
    return visit+idle


def do_run(name, app, runner, out):
    until = time.time()+130
    while time.time()<until and (runner/'progress').read_text() != 'waiting':
        time.sleep(.15)
    if time.time()>=until:
        raise TimeoutError('xcuitest not ready')
    idle = name[1]=='I'
    assert not (runner/(name+'.start')).exists()
    (runner/'plan').write_text(name)
    sent = ack = done = False
    data = {}
    while time.time()<until:
        time.sleep(.04)
        try:
            state=(runner/'progress').read_text()
            if state.startswith('no-tab'):
                raise RuntimeError(state)
            if data and state=='waiting':
                done=True
                break
            run,pid,born=(app/'launch').read_text().split()
            if name!=run:
                continue
            raw=json.loads((app/(run+'.json')).read_text())
            assert not raw['dev'] and raw['name']==name
            ev=raw['events']
            home=next(t for k,t,v in ev if k=='home')
            if not sent and time.time()*1000-home >= (17700 if idle else 4820):
                (runner/(run+'.start')).touch()
                sent=True
            if not ack and any(k=='shown' for k,t,v in ev):
                (runner/(run+'.shown')).touch()
                ack=True
            touch=[]
            if (app/'touches.json').exists():
                touch=[v for v in json.loads((app/'touches.json').read_text()) if v[1]>float(born)]
            data={**raw,'pid':int(pid),'touches':touch}
            if sent and state.startswith('done '):
                done=True
                break
        except (FileNotFoundError,ValueError,StopIteration):
            pass
    if not data:
        raise TimeoutError(name)
    (out/(name+'.trial')).write_text(json.dumps(data))
    snapshots=lambda k:[(int(t-home),v) for e,t,v in data['events'] if e==k]
    timing=[round(x[1]-home) for x in data['touches'] if x[0]==0]
    print(name,'ok' if done else 'timeout', 'touch',timing, 'mount',[x for x,v in snapshots('mount')],
          'shown',[(round(v[1]-home),v[2]) for t,v in snapshots('shown')],
          'unmount',[x for x,v in snapshots('unmount')], 'policy',snapshots('policy'),flush=True)
    return done and (idle or len(snapshots('shown'))==2)


if __name__=='__main__':
    parent, runner, app, folder, *names=sys.argv[1:]
    runner,app,out=Path(runner)/'Documents',Path(app)/'Documents',Path(folder)
    assert mem.basename(int(parent))=='launchd_sim'
    out.mkdir(exist_ok=False)
    stop=threading.Event()
    loop=threading.Thread(target=mem.watch,args=(int(parent),out/'mainmem',stop))
    loop.start()
    try:
        for name in names or plan():
            if not do_run(name, app, runner, out):
                print('Review this trial before continuing',flush=True)
                break
            if not loop.is_alive():
                raise RuntimeError('sampler stopped')
    finally:
        stop.set()
        loop.join()
