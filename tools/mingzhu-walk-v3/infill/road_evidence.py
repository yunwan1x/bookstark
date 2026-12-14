"""Bake clearance and same-level carriageway evidence. No GIS runtime in the game."""
import os, math, json, struct, re
from pathlib import Path
from collections import Counter
import shapely as sh
from shapely.geometry import LineString, Point, Polygon

ROOT=Path(__file__).parent
def load(p):return json.loads(p.read_bytes())
def main():
    gis=Path(os.environ.get("GIS_DIR","/tmp/mz3115/gis"))
    osm={str(i):t for i,t,_ in load(gis/'ways.json') if 'highway' in t}
    core=load(gis/'drive-core.json')
    outer=load(ROOT/'outer.json')
    roads=core['roads']+outer['roads']
    tags={**core['details'],**outer['tags']}
    district=load(gis/'district.json')
    fill=load(ROOT/'ground.json')
    raw=(ROOT/'flight.bin').read_bytes()
    magic,n,m=struct.unpack_from('<4sII',raw)
    assert magic==b'MZ03'
    off=12
    for _ in range(n):off+=3+4*struct.unpack_from('<BH',raw,off)[1]
    occupied=[]
    for _ in range(m):
        count=raw[off+3];off+=4
        ring=[(x*.5-14003,z*.5-18838) for x,z in struct.iter_unpack('<HH',raw[off:off+4*count])]
        off+=count*4
        if len(ring)>=3:occupied.append(Polygon(ring))
    for r in district['features']:
        if r[0] in ('building','water') and len(r[5])>=3:occupied.append(Polygon(r[5]))
        if r[0]=='road' and r[3] in ('cycleway','footway','pedestrian','path') and not r[4] and len(r[5])>1:
            occupied.append(LineString(r[5]))
    for rows in (fill['water'],(a[2] for a in fill['houses']),load(gis/'base.json')['solids'],
                 (r['points'] for r in load(ROOT.parent/'base/assets/footprints.json')),
                 (r[2] for r in load(ROOT/'regional.json')['water'])):
        occupied.extend(Polygon(r) for r in rows if len(r)>=3)
    for _,_,_,depth,units in load(ROOT/'streetscape.json')['arcades']:
        for x,z,h,w in units:
            occupied.append(Point(x-math.sin(h)*(1.22+depth/2),z-math.cos(h)*(1.22+depth/2)).buffer(math.hypot(depth,w)/2))
    for site in load(ROOT.parent/'base/assets/site-map.json'):
        occupied.append(sh.geometry.shape(site['geometry']).buffer(4))
    for r in load(ROOT/'transport.json')['rail']:
        if not r[2]:occupied.append(LineString(r[3]).buffer(3))
    # Existing roadside fixtures and cycle parking must not end up in a widened lane.
    for x,z,*_ in outer['signs']+fill['signs']+outer['bays']:
        occupied.append(Point(x,z))
    for _,_,path,*_ in load(ROOT.parent/'src/assets/campus.json')['graph']:
        if len(path)>1:occupied.append(LineString(path).buffer(2.3))
    blocks=sh.STRtree(occupied)
    refs={};data=[];lines=[]
    for _,key,name,kind,level,path in roads:
        if level or len(path)<2:continue
        t=tags.get(key,{})
        if t.get('tunnel')=='yes' or t.get('bridge')=='yes':continue
        m=re.fullmatch(r'(?:(?:rim|fill|[a-z]+-road)-)?(\d+)(?:-\d+)?',key)
        raw=osm.get(m[1],{}) if m else {}
        if raw.get('highway')==kind:
            evidence={k:v for k,v in raw.items() if k in ('lanes','lanes:forward','lanes:backward','width','turn:lanes','turn:lanes:forward','turn:lanes:backward','cycleway','busway','divider','bus:lanes')}
            if evidence:refs[key]=evidence
        line=LineString(path)
        if line.length<.1:continue
        flow=-1 if t.get('oneway')=='-1' else int(t.get('oneway') in ('yes','true','1'))
        data.append((key,name,kind,flow));lines.append(line)
    axes=sh.STRtree(lines)
    def tangent(i,d):
        line=lines[i]
        a,b=line.interpolate(max(0,d-4)),line.interpolate(min(line.length,d+4))
        return math.atan2(b.x-a.x,b.y-a.y)
    caps={};side={};count=Counter()
    for i,(key,name,kind,flow) in enumerate(data):
        if kind not in ('primary','secondary','tertiary','trunk','motorway','residential','service','unclassified'):continue
        line=lines[i]
        improve=kind in ('primary','secondary','tertiary','trunk','motorway') and key.startswith(('fill-','rim-')) and 'width' not in refs.get(key,{}) and 'lanes' not in refs.get(key,{})
        if not improve and (not name or not flow or kind=='motorway'):continue
        if improve:
            room=min(40.,max(0.,2*(line.distance(occupied[blocks.nearest(line)])-1.55)))
        else:room=0
        votes=Counter()
        steps=max(1,math.ceil(line.length/12))
        for k in range(steps):
            d=line.length*(k+.5)/steps
            p=line.interpolate(d);h=tangent(i,d)
            paired=aux=False
            for j in axes.query(p.buffer(30).envelope):
                if i==j:continue
                k2,n2,t2,f2=data[j]
                b=lines[j];s=b.project(p);q=b.interpolate(s)
                if s<.05 or s>b.length-.05:continue
                dot=math.cos(h-tangent(j,s))
                if abs(dot)<.945:continue
                gap=p.distance(q)
                if gap>30 or gap<.3:continue
                if improve:
                    # Leave room for BOTH halves and a median. Links and side
                    # roads have a different paved envelope.
                    if t2==kind:room=min(room,gap-1.6)
                    else:room=min(room,2*gap-float(tags.get(k2,{}).get('width') or 6)-2.4)
                if name and name==n2 and flow*f2*dot<-.96 and kind==t2:paired=True
                if name and name==n2 and flow*f2*dot>.96 and kind in ('service','secondary','tertiary','residential','unclassified','primary') and t2 in ('trunk','primary') and kind!=t2:
                    # A parallel, lower-class carriageway to the right of the main line.
                    if ((q.x-p.x)*math.cos(h)-(q.y-p.y)*math.sin(h))*flow>0:aux=True
            if paired:votes['paired']+=1
            if aux:votes['frontage']+=1
        if improve:caps[key]=max(0,math.floor(room*10)/10)
        for label in ('frontage','paired'):
            if votes[label]>steps*.55:
                side[key]=label;count[label]+=1;break
    payload={'refs':refs,'caps':caps,'side':side,'stops':load(gis/'zones.json')['bus_stop']}
    (ROOT/'road-evidence.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':'),sort_keys=True))
    print('road evidence',len(data),len(refs),len(caps),count)
if __name__=='__main__':main()
