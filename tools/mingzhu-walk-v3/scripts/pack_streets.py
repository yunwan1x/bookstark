"""One offline lane compiler for surveyed streets, outer tiles and raised decks."""
import json, math, os
from collections import Counter, defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
# Counts are both directions combined only on undivided roads.
TEMPLATES={'motorway':(4,6,8,10),'trunk':(4,6,8,10),'primary':(4,6,8,10,12),
           'secondary':(4,6),'tertiary':(2,4),'residential':(1,2),
           'unclassified':(1,2),'living_street':(1,2),'service':(1,2)}
BASE={'primary':9,'secondary':8,'tertiary':7,'motorway':11,'trunk':10.5,'residential':5.5}
ONE={'yes','1','true','-1'}
def number(v):
    try:return max(0,float(v))
    except (ValueError,TypeError):return 0
def single(t):
    return t.get('oneway') in ONE or t.get('junction')=='roundabout'

def apply_priority(sections,neighbors,paths,stops):
    # Model policies only on new, unprotected outer streets. Actual bus stops
    # anchor priority lanes. A simulated time policy never overwrites OSM.
    grid=defaultdict(list)
    for x,z in stops:grid[math.floor(x/80),math.floor(z/80)].append((x,z))
    def near_stop(path,w,d):
        for (x,z),(X,Z) in zip(path,path[1:]):
            dx,dz=X-x,Z-z
            length=math.hypot(dx,dz)
            if length<.05:continue
            s,c=dx/length,dz/length
            for i in range(math.floor((min(x,X)-22)/80),math.floor((max(x,X)+22)/80)+1):
                for j in range(math.floor((min(z,Z)-22)/80),math.floor((max(z,Z)+22)/80)+1):
                    for u,v in grid.get((i,j),()):
                        if not 0<=(u-x)*s+(v-z)*c<=length:continue
                        side=((v-z)*s-(u-x)*c)*d
                        if w*.3<=side<=w*.5+12:return True
        return False
    reversible={};bus=set()
    for r in sections:
        key=r['id'];t=r['t']
        if key not in paths or r['role']=='frontage' or not r['name'] or r['typ'] not in ('primary','secondary'):continue
        if any('turn:' in k or 'bus' in k for k in t):continue
        path=paths[key]
        length=sum(math.hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(path,path[1:]))
        if r['direction'] and r['count']>=3 and length>=60 and near_stop(path,r['width'],r['direction']):
            bus.add(key)
        elif not r['direction'] and r['count']==4 and r['source']=='template' and r['cap']>=16.25 and length>=70:
            reversible[key]=(r,length)
    for r in sections:
        if r['id'] in bus:
            r['t']['priority']=1;r['policy']='bus'
    # Use whole connected stretches. The busiest direction follows the
    # corridor towards the central city in the morning, out in the evening.
    while reversible:
        group=[];queue=[min(reversible)]
        for key in queue:
            if key not in reversible:continue
            group.append(reversible.pop(key))
            queue.extend(b['id'] for b in neighbors[key] if b['id'] in reversible)
        if len(group)<2 or sum(length for r,length in group)<1500:continue
        ends=Counter(tuple(p[:2]) for r,_ in group for p in (paths[r['id']][0],paths[r['id']][-1]))
        tips=[p for p,n in ends.items() if n==1]
        if len(tips)!=2:continue
        start,end=sorted(tips,key=lambda p:math.hypot(p[0]-4240,p[1]+9150),reverse=True)
        for r,_ in group:
            a,b=paths[r['id']][0],paths[r['id']][-1]
            toward=1 if (b[0]-a[0])*(end[0]-start[0])+(b[1]-a[1])*(end[1]-start[1])>0 else -1
            r.update(count=5,width=max(r['width'],16.25),policy='tidal')
            r['t']['tidal']=toward

def compile_sections(district,footprints=None,*,evidence=None,report=None):
    if evidence is None:
        evidence=json.loads((ROOT/'infill/road-evidence.json').read_bytes())
    refs,caps,side=(evidence[k] for k in ('refs','caps','side'))
    fill=district.get('infill',{})
    outer=fill.get('outer',{})
    zones=fill.get('districts',{})
    ctx=zones.get('context',{})
    land={k:zones['palette'][i] for k,i in zones.get('tiles',[])}
    def context(x,z):
        size=zones.get('tile',160)
        key=math.floor(x/size)*10000+math.floor(z/size)
        zone=land.get(key,ctx.get('zones',{}).get(str(key),'mixed'))
        if not ctx:return zone,False
        west,north=ctx['origin'];n=ctx['n'];m=ctx['step']
        i=math.floor((x-west)/m);j=math.floor((z-north)/m)
        if i<0 or j<0 or i>=n or j>=n:return zone,True
        held=ctx['holds'].get(str(j),[])
        protected=any(a<=i<b for a,b in zip(held[::2],held[1::2]))
        if zone=='mixed':
            bands=ctx['bands']
            bits=ctx['profile'][(j*bands//n)*bands+i*bands//n]
            if ((bits>>9)&7)>=4:zone='field'
            elif (bits&7)>=5:zone='built'
        return zone,protected

    sections=[];ends=defaultdict(list);policy_paths={}
    sources=(('core',district['features'],district['roadDetails']),
             ('outer',outer.get('roads',[]),outer.get('tags',{})))
    seen=set()
    for region,rows,details in sources:
        for kind,key,name,typ,level,path in rows:
            if kind!='road' or (typ not in TEMPLATES and not typ.endswith('_link')) or not path:continue
            if key in seen:continue
            seen.add(key)
            t=details.setdefault(key,{})
            if t.get('area')=='yes':continue
            ref=refs.get(key,{})
            one=single(t);direction=-1 if t.get('oneway')=='-1' else int(one)
            deck=bool(level or t.get('tunnel')=='yes' or t.get('bridge')=='yes')
            role=side.get(key,'')
            mapped=int(number(t.get('lanes')))
            raw=int(number(ref.get('lanes')))
            old=number(t.get('width')) or (mapped*3.25 if mapped else BASE.get(typ,4.5))
            # Numeric and hand-drawn IDs carry surveyed custom widths and alignments.
            mutable=key.startswith(('rim-','fill-')) and not deck and t.get('junction')!='roundabout'
            zone,held=context(*path[len(path)//2][:2])
            cap=max(old,caps.get(key,0)) if mutable and not held and not number(ref.get('width')) else old
            if mutable and not held and region=='outer' and len(path)>1:policy_paths[key]=path
            target=mapped or raw
            if target:
                source='tag' if mapped else 'osm'
                for k in ('lanes:forward','lanes:backward','turn:lanes','turn:lanes:forward','turn:lanes:backward','bus:lanes'):
                    if k in ref and raw==target:t.setdefault(k,ref[k])
            elif deck or typ.endswith('_link') or t.get('junction')=='roundabout':
                target=max(1,round(old/3.25));source='ramp' if typ.endswith('_link') else 'structure'
            elif typ not in BASE or typ=='residential':
                target=2 if old>=5.25 else 1;source='local'
            else:
                target={'motorway':8,'trunk':6,'primary':8,'secondary':4,'tertiary':2}[typ]
                if zone in ('field','lake','park','old') and typ=='primary':target=6
                if zone in ('business','industry','built') and role=='paired':
                    target={'trunk':8,'secondary':6,'tertiary':4}.get(typ,target)
                if role=='frontage':target=min(4,target)
                if one:target=target//2
                # Keep usable lanes on wide one-way collectors with no survey.
                if typ=='tertiary' and one and old>=6.1:target=2
                if typ=='secondary' and one and old>=9.6 and role!='frontage':target=3
                source='template'
            row=dict(id=key,name=name,typ=typ,region=region,zone=zone,role=role,target=target,
                     direction=direction,source=source,old=old,cap=cap,t=t)
            sections.append(row)
            if deck or not name or typ not in BASE or len(path)<2:continue
            # Only continuous, collinear links vote. A parallel frontage road,
            # crossing, bridge or the opposite carriageway cannot vote.
            for a,b,order in [(path[0],path[1],1),(path[-1],path[-2],-1)]:
                h=math.atan2(b[0]-a[0],b[1]-a[1])
                ends[name,typ,role=='frontage',tuple(a[:2])].append((row,h,direction*order))
    neighbors=defaultdict(list)
    for group in ends.values():
        for a,h,d in group:
            for b,g,e in group:
                if a is not b and d==-e and math.cos(h-g)<-.91:
                    neighbors[a['id']].append(b)
    # Resolve nearby mapped counts before smoothing untagged sections. Each
    # pass uses a snapshot so that feature order cannot affect the answer.
    for _ in range(3):
        changes=[]
        for row in sections:
            if row['source']!='template':continue
            values=[b['target'] for b in neighbors[row['id']] if b['source'] in ('tag','osm','corridor')]
            if not values:continue
            options=TEMPLATES[row['typ']]
            if row['direction']:options=[max(1,n//2) for n in options]
            mean=sum(values)/len(values)
            choices=[n for n in options if row['role']!='frontage' or n<=(2 if row['direction'] else 4)]
            n=min(choices,key=lambda v:(abs(v-mean),abs(v-row['target'])))
            changes.append((row,n))
        for row,n in changes:row.update(target=n,source='corridor')
    for r in sections:
        w=r['old'];target=r['target'];n=target
        if r['source'] in ('template','corridor'):
            unit=1 if r['direction'] else 2
            n=max(unit,min(target,math.floor(r['cap']/2.94/unit)*unit))
            if r['typ']=='residential' and w<5.25:n=1
            if n*2.94>w:w=max(w,min(n*3.25,r['cap']))
        r.update(count=n,width=w)
    for _ in range(2):
        changed=[]
        for r in sections:
            if r['source'] not in ('template','corridor'):continue
            step=1 if r['direction'] else 2
            count=min([r['count']]+[b['count']+step for b in neighbors[r['id']]])
            if count<r['count']:changed.append((r,count))
        for r,n in changed:r.update(count=n,width=max(r['old'],min(r['width'],n*3.25)))
    apply_priority(sections,neighbors,policy_paths,evidence.get('stops',[]))
    for r in sections:
        t=r.pop('t')
        if not number(t.get('lanes')):t['lanes']=str(r['count'])
        if not number(t.get('width')) or r['width']!=r['old']:t['width']=r['width']
        if r['role']=='frontage':t['frontage']=1
        if r['role']=='paired':t['divided']=1
    transport=fill.get('transport',{})
    for key,name,typ,width,layer,_ in transport.get('decks',[]):
        tags=transport.get('access',{}).get(key)
        if tags is None:continue
        explicit=number(tags.get('lanes'))
        n=int(explicit) or max(1,round(width/3.25))
        tags['lanes']=str(n)
        sections.append(dict(id=key,region='deck',typ=typ,name=name,old=width,width=width,count=n,
                             direction=-1 if tags.get('oneway')=='-1' else int(single(tags)),
                             source='tag' if explicit else 'structure'))
    print('Road sections',dict(Counter(r['region'] for r in sections)),
          dict(Counter(r['source'] for r in sections)),'widened',sum(r['width']>r['old'] for r in sections))
    if report:Path(report).write_text(json.dumps(sections,ensure_ascii=False,separators=(',',':')))
    return sections
