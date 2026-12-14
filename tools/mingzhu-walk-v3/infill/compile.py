"""Compile additive Hefei ground and flight layers from the frozen 3.102 map, OSM ways and CMAB."""
import os, pathlib, math, json, re, struct, collections
import numpy as np, shapely as s, rasterio
from scipy.spatial import cKDTree
from shapely.affinity import rotate
from extract import base,world
from shapely.geometry import LineString,Polygon,Point
root=pathlib.Path(__file__).resolve().parent
read=lambda name:json.loads(pathlib.Path(name).read_text())
district=read(base/'district.json')
state=read(base/'base.json')
ways=read(base/'ways.json')
features=district['features']
original=[row for row in features if row[0]=='road']
fmt=lambda path:[[round(x,1),round(z,1)] for x,z in path.coords]
from extent import ground,old,extensions
safeRoad=ground.buffer(-3.8);groundRoad=ground.buffer(-4);s.prepare(groundRoad);s.prepare(ground);s.prepare(old);s.prepare(world)
def parts(geom):
 if geom.geom_type=='LineString' and geom.length>=3:yield geom
 elif hasattr(geom,'geoms'):
  for p in geom.geoms:yield from parts(p)
def patch(r):
 p=Polygon(r)
 return p if p.is_valid else p.buffer(0)
def cutter(line,tree,obstacles):
 hits=tree.query(line,predicate='intersects')
 if not len(hits):return line
 return line.difference(s.union_all(obstacles[hits]))
def array(rows):return np.array(rows,dtype=object)
def tree(rows):
 rows=array(rows);return s.STRtree(rows),rows
solids=[patch(row) for row in state['solids']]
walls=solids+[patch(row[5]) for row in features if row[0]=='building' and len(row[5])>=4]+[patch(row['points']) for row in read(base/'footprints.json') if len(row['points'])>3]
for row in state['boxes']:
 x,z,w,d,h,y,yaw,*rest=row+[0,0]
 walls.append(rotate(s.box(x-w,z-d,x+w,z+d),-yaw,use_radians=True))
for k in ['terminal','hangar']:walls.append(patch(district['luogangMap'][k]))
walls.extend([patch(district['cultureMap']['ring']),LineString(district['luogangMap']['runway']).buffer(90)])
# Protect original destinations, including entrances not represented as buildings.
protected=[Point(x,z).buffer(8) for _,x,z in state['points'] if isinstance(x,(float,int)) and isinstance(z,(float,int))]
water=[patch(row[5]) for row in features if row[0]=='water' and len(row[5])>3]
for k in ['feicui','swan','nanyan']:water.append(patch(district[k+'Map']['outer']))
water.extend(patch(r) for r in district['luogangMap']['water'].values())
parks=[patch(r) for r in district['luogangMap']['park']]
parks.extend(patch(r[5]) for r in features if r[0]=='park' and len(r[5])>3)
rail=[];osmHouses=[];ponds=[]
for way,tags,pts in ways:
 if tags.get('railway') in ('rail','light_rail','subway') and not tags.get('tunnel'):rail.append(LineString(pts).buffer(4))
 if tags.get('aeroway')=='runway':walls.append(LineString(pts).buffer(70))
 if len(pts)<4 or pts[0]!=pts[-1]:continue
 if tags.get('natural') in ('water','wetland') or tags.get('waterway')=='riverbank':
  p=patch(pts)
  if p.area>45:
   water.append(p)
   if ground.contains(p) and not old.intersects(p) and p.geom_type=='Polygon':ponds.append(fmt(p.exterior))
 if tags.get('leisure')=='park' or tags.get('natural')=='wood':parks.append(patch(pts))
 if tags.get('building') not in (None,'no','roof','construction','ruins','carport') and not tags.get('demolished'):
  p=patch(pts)
  if p.geom_type=='Polygon' and p.area>=35 and world.contains(p):osmHouses.append((p,tags))
print('protected',len(walls),len(water),'ponds',len(ponds),'OSM buildings',len(osmHouses),flush=True)
roadWidth={'motorway':11,'trunk':10.5,'primary':9,'secondary':8,'tertiary':7,'residential':5.5,'cycleway':2.5,'footway':2,'path':2,'steps':1.8}
def num(v,d=0):
 try:
  x=float(v)
  return x if math.isfinite(x) else d
 except:return d
def width(t,tag):
 return num(tag.get('width')) or num(tag.get('lanes'))*3.25 or roadWidth.get(t,4.5)
oldId=collections.defaultdict(list);oldLines=[];oldPoints=[];oldCorr=[];oldWidths=[]
for _,id,name,t,l,path in original:
 if len(path)<2:continue
 line=LineString(path);w=width(t,district['roadDetails'].get(id,{}))
 k=re.search(r'(?:^|road-)(\d+)(?:-\d+)?$',id)
 if k:oldId[int(k[1])].append(line)
 oldCorr.append(line.buffer(w/2+2))
 if l==0:oldPoints.extend(path);oldLines.append(line);oldWidths.append(w)
oldTree=cKDTree(oldPoints)
oldLineIndex=s.STRtree(oldLines)
oldGuard=tree([p.buffer(max(2.3,w*.48),quad_segs=2) for p,w in zip(oldLines,oldWidths)])
barrier=tree(list(s.buffer(walls,1.6,quad_segs=2))+water+rail)
allRoads=[];groundRows=[];flightRows=[];details={};connections=collections.defaultdict(list)
types=set(roadWidth)|{'service','pedestrian','living_street','unclassified','tertiary_link','secondary_link','primary_link','motorway_link','trunk_link'}
restricted={'private','no','customers','permit'}
keptKeys={'name','access','oneway','junction','lanes','width','surface','foot','motor_vehicle','bicycle','maxspeed','bridge','layer'}
for ident,tags,pts in ways:
 typ=tags.get('highway')
 if typ not in types or tags.get('area')=='yes' or tags.get('tunnel') in ('yes','building_passage') or num(tags.get('layer'))<0:continue
 line=LineString(pts)
 w=min(28,width(typ,tags))
 if w<=0:w=roadWidth.get(typ,4.5)
 allRoads.append(line.buffer(w*.5+1.8,quad_segs=2))
 if not world.covers(line):line=line.intersection(world)
 if ident in oldId:
  # Preserve both parallel carriageways, trim the existing portion of split OSM ways.
  line=line.difference(s.union_all(oldId[ident]).buffer(6))
 if line.is_empty:continue
 elevated=tags.get('bridge')=='yes' or num(tags.get('layer'))>0
 if not elevated:line=cutter(line,*oldGuard)
 if line.is_empty:continue
 name=tags.get('name:zh') or tags.get('name','')
 private=tags.get('access') in restricted or tags.get('motor_vehicle') in restricted or tags.get('service')=='parking_aisle'
 for path in parts(line):
  if elevated or private or not groundRoad.intersects(path):
   if not elevated:flightRows.append([w,fmt(path)])
   continue
  if not groundRoad.covers(path):
   for piece in parts(path.difference(groundRoad)):flightRows.append([w,fmt(piece)])
   path=path.intersection(groundRoad)
  for piece in parts(cutter(path,*barrier)):
   points=fmt(piece)
   for end in [0,-1]:
    p=Point(points[end]);dist,ix=oldTree.query(points[end])
    ix2=oldLineIndex.nearest(p);link=oldLines[ix2];proj=link.interpolate(link.project(p));gap=proj.distance(p)
    if dist<=min(11,gap+3.5):points[end]=oldPoints[ix]
    elif gap<max(5,oldWidths[ix2]*.6+2) and (ident in oldId or gap<oldWidths[ix2]*.6+.5):
     points[end]=[round(proj.x,1),round(proj.y,1)]
     connections[int(ix2)].append(points[end])
   points=[v for i,v in enumerate(points) if not i or v!=points[i-1]]
   if len(points)<2:continue
   final=LineString(points)
   if final.length<3 or not safeRoad.covers(final) or len(barrier[0].query(final,predicate='intersects')):continue
   if final.length<8 and not name:continue
   key='fill-'+str(ident)+'-'+str(len(groundRows))
   groundRows.append(['road',key,name,typ,0,points])
   tag={k:v for k,v in tags.items() if k in keptKeys and k!='name'}
   if 'width' in tag:tag['width']=w
   if tag:details[key]=tag
# Freeze the QA results for the unchanged 3.102 authored obstacles.
conflicts=read(root/'conflicts.json')
groundRows=[r for r in groundRows if r[1] not in conflicts]
for k in conflicts:details.pop(k,None)
print('new road rows',len(groundRows),'sky',len(flightRows),collections.Counter(r[3] for r in groundRows),flush=True)
# A projection onto an old segment adds only a graph vertex. Never redraw or
# move the original pavement, signal arms or hand-edited buildings.
from scipy.spatial import cKDTree
oldIds=[r[1] for r in original if r[4]==0 and len(r[5])>=2]
split=collections.defaultdict(list)
ends={tuple(p) for row in groundRows for p in [row[5][0],row[5][-1]]}
for i,pts in connections.items():
 for a,b in pts:
  if (a,b) in ends and [a,b] not in split[oldIds[i]]:split[oldIds[i]].append([a,b])
groundCorr=[LineString(p).buffer(width(typ,details.get(k,{}))/2+2,quad_segs=2) for _,k,n,typ,h,p in groundRows]
corridor=oldCorr+groundCorr+allRoads
# Prefer edited game objects, then OSM outlines, then independent remote-sensing data.
channels=[]
for _,tags,pts in ways:
 if tags.get('waterway') in ('river','canal') and tags.get('name') and not tags.get('tunnel'):
  radius=45 if tags['name']=='南淝河' else 1+min(40,max(4,num(tags.get('width'),14)*.5))
  channels.append(LineString(pts).buffer(radius))
mask=tree(walls+protected+water+rail+corridor+channels)
parkGuard=tree(parks)
m=dict(np.load(base/'houses.npz',allow_pickle=True));houses=s.from_wkb(m['poly']);xy=s.get_coordinates(s.centroid(houses));areas=s.area(houses)
existing=array([p for p in walls if p.is_valid and 65<p.area<30000])
oldxy=s.get_coordinates(s.centroid(existing))
dist,j=cKDTree(xy).query(oldxy)
ok=(dist<18)&(np.abs(s.area(existing)-areas[j])<areas[j]*.26)
anchors=oldxy[ok];shift=anchors-xy[j[ok]]
# Use medians of matched footprints to avoid a single outlier shifting a neighbourhood.
offsets={};fallback=np.median(shift,axis=0)
for k in set(map(tuple,np.floor(xy/1500).astype(int))):
 centre=(np.array(k)+.5)*1500
 near=shift[np.sum((anchors-centre)**2,axis=1)<2300**2]
 offsets[k]=np.median(near,axis=0) if len(near)>=12 else fallback
offset=np.array([offsets[k] for k in map(tuple,np.floor(xy/1500).astype(int))])
coord,ix=s.get_coordinates(houses,return_index=True)
houses=s.set_coordinates(houses,coord+offset[ix]);xy+=offset
print('alignment',len(anchors),fallback,'corrected error median',np.median(np.linalg.norm(shift-fallback,axis=1)),flush=True)
# Exclude areas where the image indicates open water or dense vegetation.
with rasterio.open(base/'mz3101-sentinel.tif') as ds:sat=ds.read().astype('float32')
def cover(points):
 u=np.clip(((points[:,0]+14002.63)/10).astype(int),0,2999)
 v=np.clip(((points[:,1]+18837.09)/10).astype(int),0,2999)
 red,green,blue=sat[:,v,u]
 return ((green>red*1.27)&(green>blue*1.21))|((blue>red*1.35)&(green>red*1.25)&(red<68))
centres=s.get_coordinates(s.point_on_surface(houses))
shade=sum(cover(centres+[dx,dz]).astype('int8') for dx,dz in [(0,0),(7,0),(-7,0),(0,7),(0,-7)])
style={'Residence':1,'Office':5,'Industry':2,'Public service':4,'Business':3,'Other':0}
osmStyle={'residential':1,'apartments':1,'house':1,'dormitory':1,'industrial':2,'warehouse':2,'commercial':3,'retail':3,'university':4,'school':4,'hospital':4,'office':5,'hotel':5}
# Validate the exact quantised footprints that will be delivered.
def candidates():
 near=cKDTree(xy)
 for p,t in osmHouses:
  d,j=near.query([p.centroid.x,p.centroid.y])
  matched=d<12 and .55<areas[j]/p.area<1.7
  h=num(t.get('height')) or num(t.get('building:levels'))*3.15 or (m['heights'][j] if matched else 0)
  family=osmStyle.get(t['building'],style.get(m['uses'][j],0) if matched else 0)
  yield p,h,family,True
 for i in np.argsort(-areas):
  if shade[i]>=4:continue
  yield houses[i],m['heights'][i],style.get(m['uses'][i],0),False
cells=collections.defaultdict(list);new=[];flight=[];rejected=collections.Counter();audit=collections.Counter();taken=[]
def keys(p):
 x,z,u,v=p.bounds
 return [(a,b) for a in range(math.floor(x/96),math.floor(u/96)+1) for b in range(math.floor(z/96),math.floor(v/96)+1)]
def hit(idx,p,margin=0):
 return len(idx[0].query(p,predicate='dwithin',distance=margin))>0
def packRing(p,snap):
 raw=np.round(s.get_coordinates(p.exterior)/snap)*snap
 return s.Polygon(raw)
for polygon,h,fam,known in candidates():
 playable=ground.covers(polygon)
 p=packRing(polygon.simplify(1.1 if playable else 2.1),.1 if playable else .5)
 if not p.is_valid or not world.covers(p) or p.area<36 or p.area>80000 or p.area/p.length<1.12 or len(p.exterior.coords)>250:
  rejected['shape']+=1;continue
 if hit(mask,p,1.2 if known else 2.8) or not known and hit(parkGuard,p):
  rejected['reserved']+=1;continue
 slots=keys(p)
 if any(p.distance(a)<.55 for k in slots for a in cells[k]):
  rejected['duplicate']+=1;continue
 for k in slots:cells[k].append(p)
 if not h or not math.isfinite(h):h=6 if p.area<150 else 10 if fam==2 else 15;audit['estimated']+=1
 h=round(max(3,min(299,h)),1)
 if fam==3 and h>=32:fam=5
 # THREE's existing facade builder expects the exterior in the same winding as the district.
 p=s.orient_polygons(p,exterior_cw=False)
 row=[h,fam,fmt(p.exterior)]
 if playable:
  new.append(row);audit['oldGround' if old.covers(p) else 'gapGround']+=1
 else:flight.append(row)
 taken.append(p);audit['OSM' if known else 'CMAB']+=1
print('additions',len(new),len(flight),audit,'excluded',rejected,flush=True)
# Place street-name signs off the entire carriageway, with the existing game sign atlas.
signs=[];nameBuckets=collections.defaultdict(list)
occupied=tree(corridor+walls+protected+water+rail+taken)
oldSigns=cKDTree([p[:2] for p in state['sites']])
for _,k,name,t,_,pts in groundRows:
 if not name or len(name)>10 or t not in ('primary','secondary','tertiary','residential','unclassified','trunk'):continue
 line=LineString(pts);length=line.length
 if length<45:continue
 half=width(t,details.get(k,{}))*.5
 for a in range(22,int(length-10),385):
  for step in (0,10,30,-10,60):
   if a+step>=length-5:continue
   p=line.interpolate(a+step);q=line.interpolate(a+step+3)
   yaw=math.atan2(q.x-p.x,q.y-p.y)
   side=-1 if details.get(k,{}).get('oneway')!='-1' else 1
   x,z=round(p.x+side*math.cos(yaw)*(half+4.4),1),round(p.y-side*math.sin(yaw)*(half+4.4),1)
   if not ground.contains(Point(x,z)) or oldSigns.query([x,z])[0]<45:continue
   if any((x-i)**2+(z-j)**2<290**2 for i,j in nameBuckets[name]):continue
   if any((x-i)**2+(z-j)**2<40**2 for i,j,*_ in signs) or hit(occupied,Point(x,z),1.55):continue
   nameBuckets[name].append((x,z));signs.append([x,z,round(yaw+(math.pi if side<0 else 0),3),name]);break
print('signs',len(signs),'joins',sum(map(len,split.values())),flush=True)
# Separate the far-field data so walking never downloads or parses it.
blob=bytearray(struct.pack('<4sII',b'MZ03',len(flightRows),len(flight)))
def point(x,z):return struct.pack('<HH',int(round((x+14003)*2)),int(round((z+18838)*2)))
for w,p in flightRows:
 blob.extend(struct.pack('<BH',min(255,round(w*5)),len(p)))
 for x,z in p:blob.extend(point(x,z))
for h,kind,ring in flight:
 blob.extend(struct.pack('<HBB',round(h*2),kind,len(ring)-1))
 for x,z in ring[:-1]:blob.extend(point(x,z))
(root/'flight.bin').write_bytes(blob)
payload=dict(roads=groundRows,details=details,houses=new,signs=signs,joins=split,extensions=extensions,water=ponds)
(root/'ground.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')))
print('street km',sum(LineString(p).length for *_,p in groundRows)/1000,'air km',sum(LineString(p).length for _,p in flightRows)/1000)
