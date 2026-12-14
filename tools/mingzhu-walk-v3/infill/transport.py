"""Add only unmapped rail, river and road decks. Derive continuous approach heights along connected decks."""
import json,math,heapq,collections,re,pathlib
import shapely as sh
from extract import base,world
from shapely.geometry import LineString,Point,Polygon
from scipy.spatial import cKDTree
root=pathlib.Path(__file__).parent
load=lambda p:json.loads(p.read_text())
game=load(base/'district.json');new=load(root/'ground.json')
osm=load(base/'ways.json')
old=game['features']
allGround=[r for r in old+new['roads'] if r[0]=='road' and r[4]==0 and r[3] not in ['footway','steps','pedestrian','path','cycleway']]
ports=[v for row in allGround for v in row[5]]
ptree=cKDTree(ports)
limits=sh.union_all([sh.box(l,t,r,b) for l,r,t,b in new['extensions']])
sh.prepare(limits)
railIds={r['id'] for r in game['railBridges']}|{k.split(':')[0] for k in game['southMap']['rail']}
oldWay=set()
for r in old:
 if r[0]!='road':continue
 match=re.search(r'(?:^|road-)(\d+)(?:-\d+)?$',r[1])
 if match:oldWay.add(match[1])
oldDeck=sh.STRtree([LineString(r[5]) for r in old if r[0]=='road' and r[4]>0])
oldRail=sh.STRtree([LineString(r['points']) for r in game['railBridges']]+[LineString(p) for p in game['southMap']['rail'].values()])
solid=sh.STRtree([Polygon(r) for h,f,r in new['houses']]+[Polygon(r) for r in load(base/'base.json')['solids'] if len(r)>3])
rail=[];decks=[];ships=[];train=[];rivers=[];pads=[];access={}
def clip(p):
 line=LineString(p)
 if world.covers(line):return [p]
 cut=line.intersection(world)
 return [[[round(x,1),round(z,1)] for x,z in q.coords] for q in getattr(cut,'geoms',[cut]) if q.length>4]
def num(v,d=0):
 try:return float(v)
 except:return d
for way,t,pts in osm:
 name=t.get('name','')
 if t.get('tunnel') in ('yes','building_passage') or num(t.get('layer'))<0 or t.get('abandoned')=='yes':continue
 elevated=t.get('bridge') in ('yes','viaduct') or num(t.get('layer'))>0
 if t.get('aeroway')=='helipad' and world.contains(Polygon(pts)):
  p=Polygon(pts);pads.append([round(p.centroid.x,1),round(p.centroid.y,1),round(math.sqrt(p.area),1)])
 for p in clip(pts):
  line=LineString(p);length=line.length
  if length<3:continue
  if t.get('railway') in ('rail','light_rail','subway') and str(way) not in railIds and (t.get('railway')!='subway' or elevated):
   if len(oldRail.query(line.centroid,predicate='dwithin',distance=1.5)):continue
   rail.append([str(way),name,1 if elevated else 0,p])
  elif t.get('waterway') in ('river','canal') and name:
   if name=='南淝河' and line.centroid.x>7650:
    rivers.append([name,round(min(90,max(32,num(t.get('width'),58)))),p])
    if length>900:ships.append(p)
   elif not line.intersects(sh.box(-7070,-11500,9000,3000)):rivers.append([name,min(80,max(8,num(t.get('width'),14))),p])
  elif elevated and str(way) not in oldWay and t.get('highway') in ('primary','secondary','tertiary','trunk','motorway','motorway_link','trunk_link','primary_link','residential','service','unclassified','secondary_link','tertiary_link'):
   if len(oldDeck.query(line.centroid,predicate='dwithin',distance=3)):continue
   kind=t['highway'];w=num(t.get('width')) or num(t.get('lanes'))*3.25 or (4.5 if kind.endswith('_link') else {'motorway':11,'trunk':10.5,'primary':9,'secondary':8,'tertiary':7}.get(kind,5.5))
   key='deck-'+str(way)+'-'+str(len(decks))
   details={k:v for k,v in t.items() if k in ('oneway','access','foot','bicycle','motor_vehicle','lanes','junction')}
   details['width']=min(28,max(4,w));details['bridge']='yes'
   eligible=limits.covers(line) and t.get('access') not in ('no','private') and not len(solid.query(line,predicate='intersects'))
   if eligible:access[key]=details
   decks.append([key,name,kind,details['width'],max(1,min(4,num(t.get('layer'),1))),p])
# Treat height as a function of continuous distance to a ground connection.
# Edges meeting at a bridge junction take the same height there.
def profile(rows,tracks):
 graph=collections.defaultdict(list);degree=collections.Counter();heights={};starts={};aliases={}
 for row in rows:
  pts=row[-1];raised=row[2] if tracks else row[4]
  if not raised:
   for p in (pts[0],pts[-1]):starts[tuple(p)]=0
   continue
  for v in (pts[0],pts[-1]):degree[tuple(v)]+=1
  for a,b in zip(pts,pts[1:]):
   u,v=tuple(a),tuple(b);d=math.dist(a,b)
   graph[u].append((v,d));graph[v].append((u,d))
   for pt in (u,v):heights[pt]=max(heights.get(pt,0),7.5*raised)
 for pt,n in degree.items():
  if n!=1 or pt not in graph:continue
  dist,i=ptree.query(pt)
  if not tracks and dist<2.2:aliases[pt]=tuple(ports[i])
  starts[pt]=0
 queue=[(0,p) for p in starts];heapq.heapify(queue)
 while queue:
  d,p=heapq.heappop(queue)
  if starts[p]<d:continue
  for q,k in graph[p]:
   if starts.get(q,math.inf)>d+k:starts[q]=d+k;heapq.heappush(queue,(d+k,q))
 for row in rows:
  raised=row[2] if tracks else row[4]
  line=[]
  if not raised:row[-1]=[[x,z,0] for x,z in row[-1]];continue
  for a,b in zip(row[-1],row[-1][1:]):
   u,v=tuple(a),tuple(b);length=math.dist(a,b)
   if length<.1:continue
   n=max(1,math.ceil(length/18))
   for j in range(0 if not line else 1,n+1):
    f=j/n;d=min(starts.get(u,1e6)+f*length,starts.get(v,1e6)+(1-f)*length)
    y=min(heights[u]*(1-f)+heights[v]*f,d*(.042 if tracks else .075))
    x,z=aliases.get(u if j==0 else v if j==n else None,(a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])))
    if not line or math.dist(line[-1][:2],[x,z])>.1:line.append([round(x,1),round(z,1),round(y,2)])
  row[-1]=line
profile(rail,True);profile(decks,False)
rail=[r for r in rail if len(r[-1])>=2];decks=[r for r in decks if len(r[-1])>=2]
# Trains are simulated only along mapped, named long rail paths, excluding yards.
for k,name,level,pts in sorted(rail,key=lambda a:-LineString(a[-1]).length):
 if not name or not level or name in [r[0] for r in train] or LineString(pts).length<750:continue
 train.append([name,pts])
 if len(train)==7:break
# Route only bridge components with distinct ground access points. Don't merge
# stacked points with a surface junction just because their x,z happen to match.
points=set(map(tuple,ports))
groups=collections.defaultdict(list)
for key,*_,p in decks:
 if key in access:
  if any(y>0 and (x,z) in points for x,z,y in p):del access[key];continue
  for x,z,y in p:groups[x,z,y].append(key)
valid={};paths={r[0]:r[-1] for r in decks};seen=set()
for first in access:
 if first in seen:continue
 links=[first];seen.add(first);ends=set()
 for k in links:
  for x,z,y in paths[k]:
   if y==0 and (x,z) in points:ends.add((x,z))
   for q in groups[x,z,y]:
    if q not in seen:links.append(q);seen.add(q)
 if len(ends)>=2:valid.update({k:access[k] for k in links})
access=valid
# Do not put solid supports on roads, rails or in the middle of buildings.
obstacles=sh.STRtree([LineString(r[5]).buffer(7) for r in allGround]+[LineString(r[-1]).buffer(4) for r in rail if not r[2]])
piers=[]
for row in decks+rail:
 last=None
 for i,(x,z,y) in enumerate(row[-1][:-1]):
  if y<3.5 or last and math.dist(last,(x,z))<32:continue
  if not limits.contains(Point(x,z)):continue
  p=Point(x,z)
  if len(obstacles.query(p,predicate='intersects')) or len(solid.query(p,predicate='dwithin',distance=2)):continue
  piers.append([x,z,y]);last=(x,z)
out=dict(piers=piers,rail=rail,decks=decks,access=access,ships=ships,train=train,rivers=rivers,pads=pads)
print({k:len(v) for k,v in out.items()});print([r[0] for r in train]);print('km',*[round(sum(LineString(i[-1]).length for i in rows)/1000,2) for rows in [rail,decks,rivers]])
(root/'transport.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')))
