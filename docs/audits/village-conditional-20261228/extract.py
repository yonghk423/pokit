"""Create a shareable, relative-time record without app IDs, paths, or feed data."""
import json
import sys
from pathlib import Path
from capture import plan

PROCS = ('VTab','com.apple.WebKit.WebContent','com.apple.WebKit.GPU','com.apple.WebKit.Networking')


def extract(folder, name, stream):
    raw=json.loads((folder/(name+'.trial')).read_text())
    assert raw['dev'] is False and raw['name']==name
    events=raw['events']
    def values(key):
        return [v for k,t,v in events if k==key]
    def times(key):
        return [t-home for k,t,v in events if k==key]
    home,=[t for k,t,v in events if k=='home']
    policy,=values('policy')
    assert policy==[not name.startswith('B'),not name.startswith('F')]
    idle=name[1]=='I'
    times_out={k:times(k) for k in ['mount','document','loaded','foregroundDoc','guestRequest','ready','connected','painted','in','press','route','inspect','shown','unmount','authFallback']}
    touch=[[t,round(s-home,3)] for t,s,*_ in raw['touches']]
    displays=values('shown')
    frames=[round(f[1]-home,3) for f in displays]
    row=dict(name=name,enabled=policy[0],eligible=policy[1],times=times_out,
        routes=values('route'),touches=touch,frames=frames,hiddenDocs=values('document'),
        hiddenLoads=values('loaded'),feedCount=[f[2] for f in displays],
        sameView=not idle and len(values('mount'))==1 and all(f[3]==values('mount')[0] for f in displays),
        error=any(v[0]=='error' for v in values('state')))
    limit=17500 if idle else frames[-1]+1100
    samples=[]
    for stamp, group in stream:
        delta=stamp-home
        if delta<0 or delta>limit:
            continue
        if str(raw['pid']) not in group:
            raise ValueError((name,'app not in sampling group',delta))
        sizes=[0]*4
        count=0
        for pid,(proc,size) in group.items():
            i=PROCS.index(proc)
            if i==0:
                assert int(pid)==raw['pid']
            if size is None:
                if i==0:
                    raise ValueError((name,'unavailable app sample',delta))
                # Process terminated between enumeration and reading footprint.
                row.setdefault('exitedDuringRead',[]).append([delta,i])
                continue
            count+=int(i==1)
            sizes[i]+=size
        samples.append([delta,*sizes,count])
    row.update(memory=samples)
    return row


if __name__=='__main__':
    folder, output=map(Path,sys.argv[1:3])
    runs=sys.argv[3:] or plan()
    stream=[json.loads(line) for line in (folder/'mainmem').read_text().splitlines()]
    rows=[extract(folder,name,stream) for name in runs]
    output.write_text('{\n"rows":[\n'+',\n'.join(json.dumps(row,separators=(',',':')) for row in rows)+'\n]}\n')
    print(len(rows),'runs',sum(len(row['memory']) for row in rows),'samples')
