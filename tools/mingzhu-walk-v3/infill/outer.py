"""Expand playable streets without overwriting surveyed roads, buildings or compounds.
Run drive-grid.mjs once on the core build to supply drive-core.json in GIS_DIR.
World coordinates are metres. Every generated access lane is also drawn in game.
"""
import collections, heapq, json, math, struct
from pathlib import Path
import numpy as np
import shapely as sh
from shapely.geometry import Point, LineString, Polygon
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from extent import ground
from extract import world, base
root=Path(__file__).parent
def read(p):return json.loads(p.read_bytes())
core=read(base/'drive-core.json')
ways=read(base/'ways.json')
before=read(root/'transport.json')
regional=read(root/'regional.json')
outer=world.difference(ground.buffer(-4))
sh.prepare(outer)
def parts(line):
 if line.geom_type=='LineString' and line.length>=.5:yield line
 elif hasattr(line,'geoms'):
  for p in line.geoms:yield from parts(p)
def xy(p):return [round(v,1) for v in p[:2]]
def path(line):return [xy(p) for p in line.coords]
def num(v,d=0):
 try:return float(v)
 except (ValueError,TypeError):return d
def width(k,t):
 w=num(t.get('width')) or num(t.get('lanes'))*3.25 or dict(motorway=11,trunk=10.5,primary=9,secondary=8,tertiary=7,residential=5.5).get(k,4.6)
 return round(max(3.5,min(28,w)),2)
classes=set('primary secondary tertiary residential unclassified service living_street trunk primary_link secondary_link tertiary_link trunk_link motorway motorway_link'.split())
restricted={'private','no','customers','permit'}
def eligible(t):
 return (t.get('highway') in classes and t.get('area')!='yes' and t.get('abandoned')!='yes' and
         all(t.get(k) not in restricted for k in ('access','vehicle','motor_vehicle','motorcar')) and t.get('service')!='parking_aisle')
def tags(t):
 return {k:v for k,v in t.items() if k in ('oneway','lanes','junction','maxspeed','maxheight','width','access','bridge','surface','foot','bicycle','motor_vehicle','layer','tunnel')}
# The existing aerial buffer provides exact footprints in both views, and is not duplicated.
raw=(root/'flight.bin').read_bytes()
magic,n,m=struct.unpack_from('<4sII',raw)
assert magic==b'MZ03'
offset=12
for _ in range(n):offset+=3+4*struct.unpack_from('<BH',raw,offset)[1]
houses=[]
for _ in range(m):
 h,f,l=struct.unpack_from('<HBB',raw,offset);offset+=4
 ring=[(x*.5-14003,z*.5-18838) for x,z in struct.iter_unpack('<HH',raw[offset:offset+4*l])];offset+=4*l
 houses.append(Polygon(ring))
assert offset==len(raw)
inside=read(root/'ground.json')
district=read(base/'district.json')
obstacles=houses+[Polygon(r[2]) for r in inside['houses']]+[Polygon(r['points']) for r in read(base/'footprints.json') if len(r['points'])>3]
obstacles.extend(Polygon(r[5]) for r in district['features'] if r[0] in ('building','water') and len(r[5])>=4)
obstacles.extend(Polygon(r) for r in read(base/'base.json')['solids'] if len(r)>=3)
obstacles.extend(Polygon(p) for p in inside['water'])
obstacles.extend(Polygon(r[2]) for r in regional['water'] if len(r[2])>3)
for row in regional['stations']:
 if 'center' in row:obstacles.append(Point(*row['center'][:2]).buffer(88))
obstacles.extend(LineString(r[3]).buffer(3) for r in before['rail'] if not r[2])
obstacles.extend(LineString(r[2]).buffer(max(3,r[1]/2)) for r in before['rivers'])
# Existing independent shop rows must not be crossed by a new driveway.
for _,_,_,depth,units in read(root/'streetscape.json')['arcades']:
 for x,z,h,w in units:
  obstacles.append(Point(x-math.sin(h)*(1.22+depth/2),z-math.cos(h)*(1.22+depth/2)).buffer(math.hypot(depth,w)/2,quad_segs=2))
# Site geometries and the authored approach roads stay out of inferred connections.
sites=read(root.parent/'base/assets/site-map.json')
communities=json.loads((root.parent/'src/world/community-sites.js').read_text().split('=',1)[1].strip().rstrip(';').rstrip().removesuffix(']').rstrip().removesuffix(',')+']')
protected=[sh.geometry.shape(r['geometry']).buffer(6) for r in sites]+[sh.box(432,-309,820,-30)]
for name,x,z,h,w,signal,loop in communities:
 protected.append((LineString([[x,z]]+loop).convex_hull if loop else Point(x,z)).buffer(32 if loop else 85))
protected.extend(Point(x,z).buffer(12) for _,x,z in read(base/'base.json')['points'] if isinstance(x,(int,float)) and isinstance(z,(int,float)))
obstacles.extend(protected)
guard=sh.STRtree(protected)
barrier=sh.STRtree(obstacles)
blocks=sh.STRtree(houses)
def clear(line,gap):return not len(barrier.query(line,'dwithin',distance=gap))
print('barrier',len(obstacles))
roads=[];detail={};cuts=collections.defaultdict(list);deckEdits={};access={};extra=[]
byWay={str(i):t for i,t,_ in ways if eligible(t)}
known={key.split('-')[1] for key,*_ in before['decks']}
old=core['roads']
original=sh.STRtree([LineString(r[5]) for r in old if not r[4]])
for osm,t,pts in ways:
 if not eligible(t):continue
 k=t['highway'];name=t.get('name:zh',t.get('name',''))
 tunnel=t.get('tunnel') in ('yes','building_passage') or num(t.get('layer'))<0
 raised=t.get('bridge') in ('yes','viaduct') or num(t.get('layer'))>0
 if raised and str(osm) in known:continue
 line=LineString(pts)
 if not outer.intersects(line):continue
 for part in parts(line.intersection(outer)):
  p=path(part)
  if raised or tunnel:
   ident='deck-x'+str(osm)+'-'+str(len(extra))
   extra.append([ident,name,k,width(k,t),-1 if tunnel else max(1,min(4,num(t.get('layer'),1))),p])
   byWay['x'+str(osm)]=t
  else:
   if len(blocks.query(part,'dwithin',distance=1.2)):continue
   if part.length<15 and len(original.query(part.centroid,'dwithin',distance=.15)):continue
   ident='rim-'+str(osm)+'-'+str(len(roads))
   roads.append(['road',ident,name,k,0,p])
   detail[ident]=tags(t)
   detail[ident]['width']=width(k,t)
print('new surface',len(roads),sum(LineString(r[-1]).length for r in roads)/1000,'extra structures',len(extra))
surface=[r for r in old if not r[4]]+roads
ports=set(tuple(p[:2]) for r in surface for p in r[5])
points=list(ports);tree=cKDTree(points)
# Use exact junctions, not line crossings. Re-profile only outer bridges, keeping
# all pre-existing playable decks and their heights. Recompute bearings from both ends.
newDecks=[r for r in before['decks']+extra if r[0].split('-')[1] in byWay and r[0] not in before['access'] and outer.intersects(LineString([p[:2] for p in r[-1]]))]
def profile(rows,sign):
 g=collections.defaultdict(list);top={};ends=set();idx=collections.defaultdict(list)
 for i,row in enumerate(rows):
  v=row[5]=[tuple(p[:2]) for p in row[5]]
  for j in (0,-1):
   gap,k=tree.query(v[j])
   if gap<1.85:v[j]=points[k]
   ends.add(v[j])
  for p in v:
   top[p]=max(top.get(p,0),6.4 if sign<0 else row[4]*7.5);idx[p].append(i)
  for a,b in zip(v,v[1:]):
   d=math.dist(a,b);g[a].append((b,d));g[b].append((a,d))
 # Bound slopes both at end ramps and where OSM changes the layer tag.
 anchors=ends & ports
 H={p:0 if p in anchors else y for p,y in top.items()}
 q=[(y,p) for p,y in H.items()];heapq.heapify(q)
 while q:
  y,p=heapq.heappop(q)
  if y>H[p]:continue
  for u,d in g[p]:
   if H[u]>y+d*.074:H[u]=y+d*.074;heapq.heappush(q,(H[u],u))
 live=set();seen=set()
 for p in g:
  if p in seen:continue
  group={p};walk=[p]
  for a in walk:
   for b,_ in g[a]:
    if b not in group:group.add(b);walk.append(b)
  seen.update(group)
  exits=group&anchors
  if len(exits)>=2 or exits and any(world.boundary.distance(Point(v))<1 for v in group):
   for v in group:live.update(idx[v])
 for i,(key,name,k,w,layer,v) in enumerate(rows):
  if i not in live:continue
  result=[]
  for a,b in zip(v,v[1:]):
   d=math.dist(a,b)
   if d<.04:continue
   count=max(1,math.ceil(d/18))
   for j in range(1 if result else 0,count+1):
    t=j/count
    h=min(H[a]+d*t*.074,H[b]+d*(1-t)*.074,top[a]*(1-t)+top[b]*t)
    result.append([*xy([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]),round(h*sign,2)])
  if len(result)<2:continue
  tag=tags(byWay[key.split('-')[1]]);tag['width']=w
  tag['bridge' if sign>0 else 'tunnel']='yes'
  if sign<0:tag.setdefault('maxheight','4.5')
  access[key]=tag
  deckEdits[key]=result
for sign in (1,-1):profile([r for r in newDecks if sign*r[4]>0],sign)
extra=[r[:5]+[deckEdits[r[0]]] for r in extra if r[0] in access]
ramps=[['road',k,n,t,1,deckEdits[k]] for k,n,t,*_ in newDecks if k in access]
print('live decks',len(ramps),sum(LineString(r[5]).length for r in ramps)/1000,'tunnels',len([t for t in access.values() if t.get('tunnel')]))


# A one-way route needs a return path. Recheck every pass against the directed
# graph; allow short service links only at genuine surface termini.
info={**core['details'],**detail,**access}
def graph():
 ids={};src=[];dst=[];length=[];tips=collections.defaultdict(list);route=[]
 for row in old+roads+ramps:
  k=row[1];tags=info.get(k,{})
  direction=tags.get('oneway')
  forward=direction!='-1';back=direction=='-1' or direction not in ('yes','1','true') and tags.get('junction')!='roundabout'
  path=row[5];seq=[]
  for j,b in enumerate(path):
   if j and cuts.get(k):
    line=LineString([path[j-1][:2],b[:2]])
    seq.extend(sorted([t for t in cuts[k] if line.distance(Point(t))<.12 and .001<line.project(Point(t),normalized=True)<.999],key=lambda t:math.dist(t,path[j-1][:2])))
   seq.append(b)
  vv=[ids.setdefault((*p[:2],p[2] if len(p)>2 else 0),len(ids)) for p in seq]
  route.append((row,vv))
  for j,(a,b) in enumerate(zip(vv,vv[1:])):
   if a==b:continue
   d=math.dist(seq[j][:2],seq[j+1][:2])
   if forward:src.append(a);dst.append(b);length.append(d if not back else d/2)
   if back:src.append(b);dst.append(a);length.append(d if not forward else d/2)
  if row[4]==0:
   for j in (0,-1):tips[vv[j]].append(row)
 n=len(ids);mat=csr_matrix((np.ones(len(src)),(src,dst)),shape=(n,n))
 weak,groups=connected_components(mat,directed=False)
 strong,index=connected_components(mat,directed=True,connection='strong')
 center=np.argmax(np.bincount(index))
 s=np.asarray(src);d=np.asarray(dst);l=np.asarray(length)
 print('nodes',n,'weak',weak,'strong',strong,'km',*(round(v/1000,3) for v in (l.sum(),l[groups[s]==np.argmax(np.bincount(groups))].sum(),l[(index[s]==center)&(index[d]==center)].sum())))
 return list(ids),tips,index==center,groups,index,route,np.bincount(s,minlength=n),np.bincount(d,minlength=n)
def segments(route,ok):
 lines=[];meta=[]
 for row,v in route:
  if row[4] or row[1] in cuts and len(v)!=len(row[5]):continue
  for i,(a,b) in enumerate(zip(v,v[1:])):
   if a==b:continue
   lines.append(LineString([row[5][i][:2],row[5][i+1][:2]]))
   meta.append((row,a,b,ok[a] and ok[b]))
 return sh.STRtree(lines),meta
def join(row,pt,other):
 q=xy(pt)
 for v in row[5]:
  if math.dist(v[:2],q)<.16:return v[:2]
 if q not in cuts[row[1]]:cuts[row[1]].append(q)
 return q
def service(p,name,kind='link'):
 k=kind+'-'+str(len(roads))
 t=dict(access='destination',width=4.8,maxspeed=20,surface=['asphalt','paving_stones','concrete'][len(roads)%3])
 detail[k]=info[k]=t;roads.append(['road',k,name,'service',0,p])
interior=ground.buffer(-10)
def stitch(limit):
 verts,tips,ok,groups,index,route,outs,ins=graph()
 lines,meta=segments(route,ok);pairs=[];used=set()
 degree=np.bincount([i for _,v in route for a,b in zip(v,v[1:]) for i in (a,b)],minlength=len(verts))
 for i,rows in tips.items():
  if ok[i] or degree[i]>1 and outs[i] and ins[i]:continue
  x,z,y=verts[i];point=Point(x,z)
  if y or abs(world.boundary.distance(point))<1:continue
  isCore=interior.contains(point)
  source=rows[0]
  radius=min(limit,20 if isCore else 85)
  if source[3].startswith(('motorway','trunk')):radius=min(radius,16)
  if source[1].startswith('yard-'):continue
  for j in lines.query(point,'dwithin',distance=radius):
   row,a,b,main=meta[j]
   if i in (a,b) or index[i] in (index[a],index[b]) or row[1]==source[1] or row[1].startswith('yard-'):continue
   same=source[2] and source[2]==row[2]
   if row[3].startswith(('motorway','trunk')) and not same:continue
   if not main and groups[i]==groups[a]:continue
   line=lines.geometries[j];near=line.interpolate(line.project(point))
   dist=point.distance(near)
   # Never bridge a protected site, even at a gap shorter than the kerb.
   if len(guard.query(point,'dwithin',distance=1.6)):continue
   if dist>9 and row[3].endswith('_link'):continue
   if dist>13 and not (main or same):continue
   if dist>28 and (row[3]=='primary' or source[3]=='primary') and not same:continue
   if dist>.12:
    span=LineString([point,near])
    if not clear(span,2.68):continue
    if dist>6 and len(lines.query(LineString([span.interpolate(.04,normalized=True),span.interpolate(.96,normalized=True)]),'crosses')):continue
   pairs.append((dist+(0 if main else 18)+(0 if same else 3),i,j,near))
 count=0;components=set()
 for _,i,j,p in sorted(pairs,key=lambda a:a[0]):
  row,a,b,main=meta[j];key=(index[i],index[a])
  if i in used or key in components or (key[1],key[0]) in components:continue
  used.add(i);components.add(key);count+=1
  u=list(verts[i][:2]);q=join(row,list(p.coords[0]),u)
  if math.dist(u,q)>.01:service([u,q],row[2] or '街区连接路')
 print('seam links',count)
# A pair of mapped one-way carriageways may have a return junction outside the
# 30 km clip. Provide a clearly named turnaround wholly inside the simulation.
def turnarounds():
 bound=world.buffer(-24).boundary
 approaches=[]
 for row in roads:
  if not row[1].startswith('rim-'):continue
  tag=detail[row[1]]
  if tag.get('oneway') not in ('yes','1','true','-1'):continue
  line=LineString(row[5])
  p=line.intersection(bound)
  if p.geom_type!='Point' or p.is_empty:continue
  dist=line.project(p);a=line.interpolate(max(0,dist-2));b=line.interpolate(dist+2)
  heading=math.atan2(b.x-a.x,b.y-a.y)+(math.pi if tag.get('oneway')=='-1' else 0)
  approaches.append((p,heading,row))
 paired=set()
 for i,(p,h,r) in enumerate(approaches):
  if i in paired:continue
  matches=[]
  for j,(q,H,R) in enumerate(approaches):
   if i==j or j in paired or R[3]!=r[3] or (r[2] and R[2]!=r[2]):continue
   d=p.distance(q)
   if not 3<=d<=66 or math.cos(h-H)>-.84:continue
   if not clear(LineString([p,q]),2.8):continue
   matches.append((d,j))
  if not matches:continue
  d,j=min(matches);q,H,R=approaches[j];paired.update([i,j])
  a=join(r,[p.x,p.y],None);b=join(R,[q.x,q.y],None)
  # A curved return bay bulges towards the edge. It is never a through motorway.
  D=min(14,d*.44)
  u,v=math.sin(h)*D,math.cos(h)*D
  if world.boundary.distance(Point(p.x+u,p.y+v))>24:u,v=-u,-v
  curve=[a]+[xy([a[0]+(b[0]-a[0])*t+u*4*t*(1-t),a[1]+(b[1]-a[1])*t+v*4*t*(1-t)]) for t in (.15,.35,.65,.85)]+[b]
  if clear(LineString(curve),2.8):service(curve,'地图边界折返道','turn')
  else:service([a,b],'地图边界折返道','turn')
 print('boundary turnarounds',len(paired)//2)
turnarounds()
for distance in (6,25,60,85):stitch(distance)
from outer_links import approaches
approaches(graph(),world,barrier,join,service)
# Driveways for outer residential and commercial clusters. Seed on the
# street-facing side only. Keep the last few metres clear for the front door.
local=[r for r in roads if not r[3].endswith('_link') and r[3] not in ('motorway','trunk','primary')]
localGrid=sh.STRtree([LineString(r[-1]) for r in local])
streets=sh.STRtree([LineString(r[-1]) for r in surface])
entrance=[];yards=[];shops=0;served=set()
centers=sh.centroid(houses)
nearest=localGrid.nearest(centers)
for i,(house,mid,j) in enumerate(zip(houses,centers,nearest)):
 row=local[j];road=localGrid.geometries[j]
 length=road.distance(mid);q=road.interpolate(road.project(mid))
 px,pz=q.x,q.y
 ring=list(house.exterior.coords);candidates=[]
 for u,(a,b) in enumerate(zip(ring,ring[1:])):
  w=math.dist(a,b)
  if w<2:continue
  dx,dz=(b[1]-a[1])/w,(a[0]-b[0])/w
  x,z=(a[0]+b[0])/2+dx*1.22,(a[1]+b[1])/2+dz*1.22
  if not clear(Point(x,z),.64):continue
  direct=(px-x)*dx+(pz-z)*dz
  gap=math.hypot(px-x,pz-z)
  score=gap-min(14,w)*.32-direct*.21
  candidates.append((score,u,x,z,w,dx,dz,gap,direct))
 if not candidates or len(guard.query(house,'intersects')):
  entrance.append([]);continue
 _,u,x,z,w,dx,dz,gap,direct=min(candidates)
 retail=0
 if 4<gap<34 and w>9 and direct>gap*.56 and house.area>100 and row[3] not in ('service','living_street') and clear(LineString([(x,z),(px,pz)]),.78):
  # One or two storefronts on either side of the lobby.
  for bit,side in ((1,-1),(2,1)):
   shift=side*min(5.9,w*.29)
   if clear(Point(x-dz*shift,z+dx*shift),.85):retail+=bit;shops+=1
 entrance.append([u,int(j),retail])
 if not (38<gap<148 and direct>.62*gap and w>=9 and house.area>=195) or not outer.contains(mid):continue
 key=(math.floor(x/80),math.floor(z/80))
 if key in served:continue
 lane=LineString([(px,pz),(x,z)])
 end=lane.interpolate(gap-7)
 segment=LineString([q,end])
 if not clear(segment,3.4) or len(streets.query(LineString([segment.interpolate(2),end]),'crosses')):continue
 if len(blocks.query(end,'dwithin',distance=60))<3:continue
 served.add(key);yards.append((row,[px,pz],xy(end.coords[0])))
# Entrance road indices refer to the unchanged prefix of the list.
lookup={r[1]:i for i,r in enumerate(roads)}
for e in entrance:
 if e:e[1]=lookup[local[e[1]][1]]
yardTree=sh.STRtree([LineString([p,q]) for _,p,q in yards]);connected=set()
for i,(r,p,q) in enumerate(yards):
 if any(k in connected for k in yardTree.query(yardTree.geometries[i],predicate='dwithin',distance=6)):continue
 connected.add(i);a=join(r,p,q);service([a,q],'街坊通道','court')
print('doors',sum(bool(e) for e in entrance),'shop bays',shops,'courts',len(connected))
graph()
data=dict(bounds=list(world.bounds),roads=roads,tags=detail,joins=cuts,access=access,extra=extra,profiles={k:v for k,v in deckEdits.items() if not k.startswith('deck-x')},entrance=entrance)
from outer_furniture import furniture
data.update(furniture(roads,detail,clear,outer,streets,read(base/'zones.json')))
(root/'outer.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
