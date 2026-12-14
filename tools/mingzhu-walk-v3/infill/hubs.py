"""Compile regional sites against the exact transport/ground snapshot shipped by this build.
Coordinates are local UTM metres. Never infer a railway from two station names."""
from extract import base,world,json,sh,math,np,pathlib,collections
from shapely.geometry import Point,LineString,Polygon
here=pathlib.Path(__file__).parent
read=lambda path:json.loads(path.read_text())
rows=read(base/'hubs.json')
ground=read(here/'ground.json')
transit=read(here/'transport.json')
district=read(base/'district.json')
f=lambda x:round(float(x),1)
def xy(point):return [f(point.x),f(point.y)]
def simplify(p,tol):return [[f(x),f(z)]for x,z,*_ in p.simplify(tol,preserve_topology=True).coords]
def geom(p):
 if len(p)==1:return Point(p[0])
 if len(p)<4 or p[0]!=p[-1]:return LineString(p)
 return Polygon(p).buffer(0)
def bounds(p):
 if p.is_empty:return []
 if p.geom_type=='Polygon':return [p]
 return [q for g in getattr(p,'geoms',[]) for q in bounds(g)]
def frame(line,d):
 x,z=xy(line.interpolate(d))
 a,b=line.interpolate(max(d-12,0)),line.interpolate(d+12)
 angle=math.atan2(b.x-a.x,b.y-a.y)
 c,s=math.cos(angle),math.sin(angle)
 def local(X,Z):return [f((X-x)*c-(Z-z)*s),f((X-x)*s+(Z-z)*c)]
 def worldAt(l,r):return [f(x+l*c+r*s),f(z-l*s+r*c)]
 return x,z,round(angle,5),local,worldAt
out={}
houses=[geom(p)for _,_,p in ground['houses']]+[geom(p)for k,_,n,t,layer,p,*_ in district['features'] if k=='building']
built=sh.STRtree(houses)
def clear(pt,r=2.6):return not len(built.query(Point(pt),predicate="dwithin",distance=r))
roads=sh.STRtree([LineString(q[5])for q in district['features']+ground['roads']if q[0]=='road' and len(q[5])>1])
def offRoad(pt,r=4.2):return not len(roads.query(Point(pt),predicate="dwithin",distance=r))
tags={str(i):t for k,i,t,p in rows if k=='track'}
def classify(i,n):
 t=tags.get(i.split(':')[0],{})
 if '轨道交通' in n:return 'metro'
 if t.get('highspeed')=='yes' or any(w in n for w in ['高速','客专','沪蓉','新客','动车']):return 'emu'
 if any(w in n for w in ['专用','绕行','双雷','淮南','物流','出入库','联络']) or t.get('service')=='yard':return 'freight'
 return 'express'
rail=transit['rail']
lines=[LineString(p) for i,n,c,p in rail]
types=[classify(i,n)for i,n,c,p in rail]
out['trackTypes']=''.join(k[0] if k!='express' else 'p' for k in types)
links=collections.defaultdict(list)
for j,(_,n,c,p) in enumerate(rail,1):
 links[tuple(p[0][:2])].append(j);links[tuple(p[-1][:2])].append(-j)
def section(j):return rail[abs(j)-1][3][::1 if j>0 else -1]
def extend(j,used):
 refs=[];pts=section(j);total=0
 while total<4400:
  a,b=np.array(pts[-2][:2]),np.array(pts[-1][:2])
  available=[]
  for other in links[tuple(b)]:
   if abs(other) in used:continue
   p=section(other);u=np.array(p[1][:2])-b
   score=np.dot(b-a,u)/(np.linalg.norm(b-a)*np.linalg.norm(u)+1e-9)
   if score<.83 or abs(p[0][2]-pts[-1][2])>1.2:continue
   name=rail[abs(other)-1][1]
   available.append((score+.12*(name==rail[abs(j)-1][1])+.01*bool(name),other))
  if not available:break
  j=max(available)[1];used.add(abs(j));refs.append(j);pts=section(j)
  total+=lines[abs(j)-1].length
 return refs
def service(index,q):
 j=index+1;used={j}
 forwards=extend(j,used)
 refs=[-r for r in reversed(extend(-j,used))]+[j]+forwards
 line=LineString([p for v in refs for p in section(v)])
 if line.project(q)>line.length*.5:
  refs=[-v for v in reversed(refs)];line=line.reverse()
 d=line.project(q)
 return refs,line,d
platforms=[geom(p)for k,i,t,p in rows if k=='platform' and t.get('railway')=='platform' and len(p)>3]
stations=[]
for k,i,t,p in rows:
 if k!='station' or len(p)!=1 or not t.get('name'):continue
 n=t['name'];q=Point(p[0])
 if n=='合肥南':continue # The existing surveyed station has its own track and passenger service.
 choices=[(j,l.distance(q))for j,l in enumerate(lines) if l.distance(q)<88 and l.length>192 and types[j]!='metro']
 if not choices:continue
 kind='emu' if n in ('合肥西','肥西','蜀山东') else 'express' if n in ('合肥','长安集','竹溪') else 'freight'
 def score(pair):
  j,gap=pair
  return gap+16*(types[j]!=kind)+26*(not rail[j][1])+22*(lines[j].length<625)
 index=min(choices,key=score)[0]
 refs,line,d=service(index,q)
 if n=='合肥西':
  # The middle express tracks are separated by only 5 m. Use the
  # adjacent mapped lead, oriented towards the same end of the yard.
  berth=next((j for j,gap in choices if str(rail[j][0])=='1282885208'),None)
  if berth is not None:
   turn,run,stop=service(berth,q)
   if run.interpolate(stop+30).distance(line.interpolate(d+30))>45:
    turn=[-a for a in reversed(turn)];run=run.reverse();stop=run.project(q)
   if run.length-stop>830:
    refs,line,d=turn,run,stop
 x,z,yaw,local,at=frame(line,d)
 major=n in ('合肥西','合肥');freight=kind=='freight'
 pads=[]
 for shape in platforms:
  if shape.distance(q)>220:continue
  box=Polygon([local(*p)for p in shape.exterior.coords]).bounds
  l,b,r,h=box
  if h-b<36 or r-l>29:continue
  pads.append([f((l+r)/2),f((h+b)/2),f(r-l),f(h-b)])
 if not pads:pads=[[6,0,7,139 if freight else 216]]
 portals=[]
 if major:
  # Resolve the actual track fan in the station's frame. Bounding a slanted
  # OSM polygon by an axis-aligned rectangle can put the edge over a rail.
  nearby=[LineString([local(*p[:2]) for p in shape.coords]) for shape in lines if shape.distance(q)<530]
  def trace(v):
   cut=LineString([(-152,v),(152,v)])
   return sorted(f(p.x) for run in nearby for p in sh.get_parts(run.intersection(cut)) if p.geom_type=='Point')
  def trim(row):
   mid,along,width,length=row
   low,high=mid-min(width,13)/2,mid+min(width,13)/2
   # Keep the last tapered metres clear of turnout blades at each end.
   length-=36
   for v in np.linspace(along-length/2,along+length/2,16):
    for a in trace(v):
     if a<mid:low=max(low,a+1.87)
     else:high=min(high,a-1.87)
   if high-low<3:raise ValueError((n,row,low,high))
   return [f((low+high)/2),along,f(high-low),f(length)]
  pads=list(map(trim,pads))
  for side in (-1,1):
   edge=max(side*b+h/2 for a,b,w,h in pads)
   for step in range(4):
    v=f(side*(edge+12+step*48))
    portals.append([v,trace(v)])
 # Align platform roofs with surveyed footprints. Access is on the outside of the track fan.
 left=min(-17,min(a-w/2-6 for a,b,w,h in pads));right=max(17,max(a+w/2+6 for a,b,w,h in pads))
 if major:left,right=(-196,196) if n=='合肥西' else (min(left,-93),max(right,93))
 side=1 if n in ('肥西','合肥西','蜀山东','竹溪') else -1
 door=None
 for sign in [side,-side]:
  for v in [0,16,-16,29,-29,42,-42,63,-63]:
   u=(right if sign>0 else left)+sign*(6 if major else 24)
   if clear(at(u,v),4.3) and offRoad(at(u,v),2.4):
    door=[f(u),v];break
  if door:break
 if not door:raise ValueError(n)
 label=n if '基地' in n else n+'站'
 key={'合肥':'railHefei','合肥西':'railWest'}.get(n,'railHub'+str(i))
 row=dict(key=key,name=label,id=i,kind=kind,line=rail[index][1] or '站场联络线',path=refs,
  center=[x,z,yaw],d=f(d),platforms=sorted(pads),door=door,major=major,edges=[f(left),f(right)])
 if portals:row['portals']=portals
 stations.append(row)
 print(label,kind,row['line'],len(pads),door,at(*door),int(line.length-d))
out['stations']=stations
# Water and park layers
# Multipolygon holes are retained as dry land. Do not overpaint a surveyed shoreline.
oldLakes={'天鹅湖','南艳湖','翡翠湖','董铺水库'}
oldWater=sh.STRtree([geom(p)for p in ground['water']]+[geom(p) for k,_,_,t,_,p,*_ in district['features']if k=='water' and len(p)>3])
areas=[];islands=[];docks=[];waters=[];channels=[]
runway=LineString(district['luogangMap']['runway'])
*_,airfieldAt=frame(runway,0)
terminal=Polygon([airfieldAt(u,d) for u,d in [(-613,915),(-70,915),(-70,1540),(-613,1540)]])
for k,i,t,p in rows:
 if k=='channel':
  if len(p)>1:channels.append((t.get('name',''),LineString(p)))
 if k=='island' and len(p)>3 and p[0]==p[-1]:
  islands.extend(bounds(geom(p).intersection(world).difference(terminal)))
 if k!='water' or len(p)<4 or p[0]!=p[-1]:continue
 n=t.get('name','')
 shape=Polygon(p,[r for r in t.get('holes',[]) if len(r)>3]).buffer(0)
 for poly in bounds(shape.intersection(world).difference(terminal)):
  if poly.area<370:continue
  waters.append(poly)
  if n in oldLakes:continue
  for ring in poly.interiors:
   if Polygon(ring).area>75:islands.append(Polygon(ring))
  if len(oldWater.query(poly.representative_point(),predicate='within')):continue
  areas.append((n,t.get('water','pond'),poly))
def quay(i,name,p):
 land=Polygon(p)
 river='派河' if '派河' in name else '南淝河'
 line=min([q for n,q in channels if n==river],key=land.distance)
 candidates=[LineString([a,b]) for a,b in zip(p,p[1:]) if math.dist(a,b)>91]
 edge=max(candidates,key=lambda e:e.length-1.1*e.centroid.distance(line))
 if sh.is_ccw(land.exterior):edge=edge.reverse()
 # land on local +x, water on local -x
 x,z,yaw,loc,at=frame(edge,edge.length/2)
 if not land.contains(Point(at(7,0))):x,z,yaw,loc,at=frame(edge.reverse(),edge.length/2)
 d=line.project(Point(x,z))
 route=sh.ops.substring(line,max(0,d-1377),d+1380).intersection(world.buffer(-24))
 if route.geom_type!='LineString':route=max(route.geoms,key=lambda q:q.length)
 if loc(*route.coords[0])[1]>0:route=route.reverse()
 start=route.project(Point(x,z))
 q=next(poly for poly in waters if poly.contains(route.interpolate(start)))
 # The passenger launch leaves from a floating berth beside the dry dock.
 u=next(a for a in range(0,117)if q.contains(Point(at(-a,0))))
 assert not q.contains(Point(at(6,0))) and u<85
 path=sh.ops.substring(route,start,route.length)
 path=LineString([at(-u-9,0),*sh.ops.substring(path,95,path.length).coords])
 docks.append(dict(key='portPaihe' if river=='派河' else 'portHefei',name=name,river=river,id=i,
  center=[x,z,yaw],width=f(edge.length),off=u,cruise=simplify(path,1.25),freight=simplify(route,1.28)))
import shapely.ops
for k,i,t,p in rows:
 if k=='wharf' and t.get('name') and len(p)>5:quay(i,t['name'],p)
def cruise(poly,n):
 # Offset the cruise loop from every bank and hole; no straight chords over headlands.
 from shapely.ops import nearest_points
 parts=bounds(poly.buffer(-31,quad_segs=3))
 if not parts:return
 loop=max(parts,key=lambda a:a.area).exterior.simplify(2)
 if loop.length<307 or not poly.buffer(-15).covers(loop):return
 for j in range(79):
  a=loop.interpolate(j/79,normalized=True)
  b=nearest_points(a,poly.exterior)[1];da=a.distance(b)
  if da>68 or da<23:continue
  dx,dz=(b.x-a.x)/da,(b.y-a.y)/da
  door=[f(b.x+dx*6.6),f(b.y+dz*6.6)]
  if not world.buffer(-46).contains(Point(door)) or not clear(door,5) or not offRoad(door,4) or poly.distance(Point(door))<4:continue
  d=loop.project(a)
  path=LineString([*sh.ops.substring(loop,d,loop.length).coords,*sh.ops.substring(loop,0,d).coords[1:]])
  return dict(key='lakePier'+str(len(docks)),name=n+' · 游船码头',center=[*xy(b),round(math.atan2(-dz,dx),5)],off=f(da),cruise=simplify(path,.12))
waterRows=[];dry=[]
for n,kind,p in sorted(areas,key=lambda q:-q[2].area):
 tol=2.4 if p.area>1e5 else .92
 q=p.simplify(tol)
 if q.is_empty or q.geom_type!='Polygon':continue
 ring=simplify(q.exterior,.05)
 holes=[simplify(i,.05)for i in q.interiors if Polygon(i).area>75]
 entry=[n,kind,ring,holes]
 waterRows.append(entry)
 if n and p.area>200000 and kind in ('lake','reservoir') and not any(d['name'].startswith(n+' ·')for d in docks):
  dock=cruise(p,n)
  if dock:docks.append(dock)
# Keep original piers; group adjacent fingers of the same marina.
piers=[]
for k,i,t,p in rows:
 if k!='wharf' or t.get('name'):continue
 g=geom(p)
 if g.length<4:continue
 piers.append([i,simplify(g.exterior if isinstance(g,Polygon)else g,.35)])
for p in sorted(islands,key=lambda p:-p.area):
 if p.area<76 or any(r.contains(p.representative_point())for r,_ in dry):continue
 if any(Polygon(district[k]['outer']).buffer(0).intersects(p) for k in ('feicuiMap','swanMap')):continue
 dry.append((p,simplify(p.exterior,1.04)))
# Only draw the old centre strips where there is no new water polygon.
# Keeping the old long sloping strip above a navigable river buried ships.
wet=sh.union_all([Polygon(p,q).buffer(0) for _,_,p,q in waterRows])
sh.prepare(wet)
out['riverMask']=[''.join('1' if wet.covers(LineString([a[:2],b[:2]])) else '0' for a,b in zip(points,points[1:])) for _,_,points in transit['rivers']]
out.update(water=waterRows,islands=[q for p,q in dry],docks=docks,piers=piers)
# Park clusters are fitted inside a dry pocket of each parcel. Keep the
# existing individually surveyed gardens and transport reserves intact.
keep={'骆岗公园','合肥园博园','大蜀山森林公园','合肥植物园','南艳湖公园','翡翠湖风景区','合肥野生动物园','天鹅湖公园','望湖公园'}
from shapely.ops import unary_union
waterTree=sh.STRtree(waters)
railTree=sh.STRtree(lines)
reserved=[runway.buffer(263),terminal]
for d in docks:
 x,z,a=d['center'];reserved.append(Point(x,z).buffer(339 if d.get('river') else 22))
for s in stations:reserved.append(Point(*s['center'][:2]).buffer(240 if s['major']else 74))
parks=[];source=[]
for k,i,t,p in rows:
 if k!='park' or t.get('tourism')=='zoo' or t.get('name') in keep:continue
 if len(p)>3 and p[0]==p[-1]:area=Polygon(p,[r for r in t.get('holes',[])if len(r)>3]).buffer(0)
 elif len(p)==1 and t.get('name') and not t.get('name','').endswith('园') and t.get('leisure')=='playground':area=Point(*p[0]).buffer(15)
 else:continue
 if area.is_empty or area.area<82:continue
 source.append((i,t,area.intersection(world.buffer(-10))))
for i,t,shape in sorted(source,key=lambda p:-p[2].area):
 name=t.get('name','')
 theme='theme' if t.get('tourism')=='theme_park' else 'kids' if '乐园' in name or t.get('leisure')=='playground' else 'wetland' if any(c in name for c in ('水','湿地','湖','河','滨'))else 'wood' if '森林'in name else 'garden' if t.get('leisure')=='garden' or '花'in name else 'city'
 area=shape.simplify(.84)
 obstacles=[q for q in reserved if q.intersects(area)]
 for tree,margin in [(waterTree,3.5),(built,3.2),(roads,7.8),(railTree,6.8)]:
  for idx in tree.query(area,predicate='intersects'):
   q=tree.geometries[idx]
   obstacles.append(q.buffer(margin,quad_segs=2))
 parts=bounds(area.difference(unary_union(obstacles)).buffer(-1.4,quad_segs=2))
 if not parts:continue
 candidates=[]
 for part in sorted(parts,key=lambda q:-q.area)[:6]:
  if part.area<50:continue
  line=sh.maximum_inscribed_circle(part,tolerance=max(.41,math.sqrt(part.area)/130))
  candidates.append((line.length,Point(line.coords[0]),part))
 if not candidates:continue
 radius,a,plot=max(candidates,key=lambda q:q[0])
 if radius<4.6:continue
 rad=min(radius*.95,156 if theme=='theme' else 74 if name else 43)
 if theme=='theme' and rad<64:print('Compact',name,rad)
 # Additional shaded garden spots use a repeatable grid clipped by the same exclusions.
 step=max(13,math.sqrt(plot.area/(53 if name else 12)))
 l,b,r,h=plot.bounds
 trees=[]
 sh.prepare(plot)
 for x in np.arange(l+step*.5,r,step):
  for z in np.arange(b+step*.5,h,step):
   q=Point(x+step*.25*math.sin(z),z+step*.25*math.cos(x))
   if plot.contains(q) and q.distance(a)>rad+3:trees.append(xy(q))
 key='sunacLand' if i==542158505 else 'parkHub'+str(i)
 if any(p['key']==key for p in parks):key+='p'+str(len(parks))
 parks.append(dict(id=i,key=key,name=name,kind=theme,center=xy(a),r=f(rad),trees=trees))
 reserved.append(a.buffer(rad+3))
out['parks']=parks
# Sparse exclusions share the existing cover grid. Avoid grass, crops and
# tree clumps growing through water, loading platforms or attraction pads.
import gzip,struct
buf=gzip.decompress((here/'cover.bin').read_bytes())
west,north=struct.unpack_from('<dd',buf,8)
visible=np.frombuffer(buf,dtype=np.uint8,count=9000000,offset=24).reshape((3000,3000))
mask=np.zeros((3000,3000),dtype=bool)
def reserve(poly):
 l,b,r,h=poly.bounds
 i=max(0,int((l-west)//10));j=max(0,int((b-north)//10))
 u=min(3000,int((r-west)//10+1));v=min(3000,int((h-north)//10+1))
 y,x=np.nonzero(visible[j:v,i:u]);x+=i;y+=j
 if len(x):mask[y,x]|=sh.contains_xy(poly,west+5+x*10,north+5+y*10)
for poly in waters:reserve(poly)
for k,i,t,p in rows:
 if k=='wharf' and t.get('name'):reserve(geom(p))
for p in parks:reserve(Point(p['center']).buffer(p['r']+4))
for p in stations:reserve(Point(*p['center'][:2]).buffer(179 if p['major']else 42))
cuts=np.flatnonzero(np.diff(np.pad(mask.ravel().astype(int),1)))
out['clearCover']=cuts.tolist()
print('cover exclusions',mask.sum(),len(cuts)//2)
print('parks',len(parks),collections.Counter(p['kind'] for p in parks),len([p for p in parks if p['name']]),sum(len(p['trees'])for p in parks))
print([(p['name'],p['r'],p['center'])for p in parks if p['kind']=='theme'])
print('water',len(waterRows),'islands',len(dry),'docks',[(r['name'],r['off']) for r in docks],'piers',len(piers))
(here/'regional.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
