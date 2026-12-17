"""Build district palettes, ground frontages, surface lots and intersection approaches.
Run after the geometry bake. No network access or runtime GIS dependency."""
from extract import base
from pathlib import Path
from collections import Counter,defaultdict
import shapely as sh, math, json, zlib
from shapely.geometry import shape,Point,LineString,Polygon
from scipy.spatial import cKDTree
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.pack_streets import compile_sections
root=Path(__file__).resolve().parent.parent
read=lambda p:json.loads(Path(p).read_text())
district=read(base/'district.json')
zones=read(base/'zones.json')
g=read(root/'infill/ground.json')
sites=read(root/'base/assets/site-map.json')
community=json.loads((root/'src/world/community-sites.js').read_text().split('=',1)[1].strip().rstrip(';').rstrip().removesuffix(']').rstrip().removesuffix(',')+']')
survey=read(root/'qa-auto/building-survey.json')['result']
district['features'].extend(g['roads'])
district['roadDetails'].update(g['details'])
district['infill']=g
compile_sections(district,read(base/'footprints.json'))
features=district['features']
def polygon(ring):
 p=Polygon(ring)
 return p if p.is_valid else p.buffer(0)
# Keep precise site shapes, including multipolygons. Use a conservative corridor
# around explicit circulation routes for estates with no available boundary.
keep=[shape(r['geometry']).buffer(7) for r in sites]
keep.extend([sh.box(432,-309,820,-30)])
names={r[0] for r in community}
for name,x,z,yaw,w,signal,loop in community:
 keep.append((LineString([[x,z]]+loop).convex_hull if loop else Point(x,z)).buffer(32 if loop else 85))
for k,x,z in read(base/'base.json')['points']:
 if isinstance(x,(float,int)) and isinstance(z,(float,int)):keep.append(Point(x,z).buffer(12))
lots=[];uses=[];park=[];wet=[];solid=[]
def lot(typ,name,p):
 if p.is_empty:return
 if typ=='parking':park.append(p);return
 if name and any(q in name for q in names):keep.append(p.buffer(6))
 kinds={'school':'school','college':'school','university':'school','hospital':'hospital','construction':'works',
 'commercial':'business','retail':'business','industrial':'industry','residential':'home','park':'park','forest':'park','grass':'park'}
 if typ in kinds:
  lots.append(p);uses.append(kinds[typ])
for key,t,name,ring in zones['lots']:lot(t,name,polygon(ring))
for k,key,name,t,h,pts in features:
 if len(pts)<3:continue
 if k=='land':lot(t,name,polygon(pts))
 if k=='building':solid.append(polygon(pts))
 if k=='water':wet.append(polygon(pts))
solid.extend(polygon(f['points']) for f in read(base/'footprints.json') if len(f['points'])>2)
solid.extend(polygon(r) for h,f,r in g['houses'])
wet.extend(polygon(r) for r in g['water'])
wet.extend(polygon(district[key+'Map']['outer']) for key in ['swan','nanyan','feicui'])
lotTree=sh.STRtree(lots);mask=sh.STRtree(keep);water=sh.STRtree(wet)
def covered(p):return bool(len(mask.query(p,predicate='intersects')))
def use(p):
 a=lotTree.query(p,predicate='intersects')
 return uses[min(a,key=lambda i:(lots[i].area,i))] if len(a) else ''
tile=160
def key(x,z):return math.floor(x/tile)*10000+math.floor(z/tile)
mix=defaultdict(Counter); streets=[]; arms=defaultdict(list); segmentTypes=[]
for h,f,r in g['houses']:
 x,z=r[0];mix[key(x,z)][['mixed','home','industry','business','school','business'][f]]+=1
for k,id,name,t,layer,path in features:
 if k!='road' or layer or len(path)<2:continue
 tags=district['roadDetails'].get(id,{})
 if tags.get('bridge')=='yes' or tags.get('tunnel')=='yes' or tags.get('access') in ('no','private'):continue
 if t not in ('primary','secondary','tertiary','residential','living_street','service','unclassified','pedestrian'):continue
 line=LineString(path)
 streets.append(line);segmentTypes.append(t)
 for x,z in path:mix[key(x,z)].update()
 if t not in ('primary','secondary','tertiary') or not name or tags.get('junction')=='roundabout':continue
 width=float(tags.get('width') or {'primary':9,'secondary':8,'tertiary':7}[t])
 one=str(tags.get('oneway')) in ('yes','1','true','-1')
 for i,(x,z) in enumerate(path):
  for j in (i-1,i+1):
   if 0<=j<len(path):
    X,Z=path[j];incoming=(not one or (j<i)!=(tags.get('oneway')=='-1'))
    arms[(x,z)].append((math.atan2(X-x,Z-z),width,name,incoming,one,math.hypot(X-x,Z-z),id))
roads=sh.STRtree(streets)
palette=['mixed','home','industry','business','school','hospital','lake','old','park','works']
def profile(x,z,p):
 kind=use(p)
 if kind not in ('industry','school','hospital','park','works'):
  if 5450<x<7580 and -10485<z<-8375:return 'old'
  if wet and water.query(p,predicate='dwithin',distance=155).size:return 'lake'
 if kind:return kind
 c=mix[key(x,z)]
 return c.most_common(1)[0][0] if c else 'mixed'
tiles=[]
for n in sorted(mix):
 i,j=divmod(n+5000,10000);j-=5000
 x,z=(i+.5)*tile,(j+.5)*tile;p=Point(x,z)
 if not covered(sh.box(x-80,z-80,x+80,z+80)):tiles.append([n,palette.index(profile(x,z,p))])
# No new facade override or generated retail against a protected or unverified wall.
doors={};counts=Counter()
for id,name,t,f,h,area,road,custom,x,z,yaw,offset,width in survey:
 p=Point(x,z)
 if custom or covered(p.buffer(max(9,min(width/2,25)))):counts['protected']+=1;continue
 q=profile(x,z,p);actual=use(p)
 index=roads.nearest(p);line=streets[index]
 near=line.interpolate(line.project(p));dist=near.distance(p)
 front=(near.x-x)*math.sin(yaw)+(near.y-z)*math.cos(yaw)
 canShop=(actual not in ('park','works','school','hospital','industry','home') and
          f==3 and not name and t in ('','retail','commercial','yes') and width>=3.2 and
          offset<=1.3 and 2<dist<52 and front>dist*.18 and segmentTypes[index]!='service')
 seed=zlib.crc32(id.encode())
 doors[seed]=[palette.index(q),int(canShop)]
 counts[q]+=1;counts['frontages']+=canShop
# Add signals only at true shared ground vertices. Limit generated arms to
# near-orthogonal approaches, outside protected grounds and mapped junctions.
obstacles=sh.STRtree(solid+wet)
existing=read(base/'base.json')['sites']
mapped=cKDTree(zones['traffic_signals'])
signals=[];real=0
for (x,z),adj in sorted(arms.items()):
 if len(adj) not in (3,4) or not any(a[-1].startswith('fill-') for a in adj):continue
 if len({a[2] for a in adj})<2 or any(a[4] or a[5]<17 for a in adj):continue
 if covered(Point(x,z).buffer(26)) or any((x-a)**2+(z-b)**2<70**2 for a,b,*_ in existing):continue
 if any(math.hypot(x-r[0][0],z-r[0][1])<85 for r in signals):continue
 dirs=[round((a[0]-adj[0][0])*2/math.pi)%4 for a in adj]
 if len(set(dirs))<len(adj) or any(abs(math.sin(2*(a[0]-adj[0][0])))>.45 for a in adj):continue
 observed=mapped.query((x,z))[0]<22
 if not observed and (min(a[1] for a in adj)<7 or max(a[1] for a in adj)<8):continue
 rows=[]
 for axis,(angle,w,name,_,_,length,id) in zip(dirs,adj):
  s,c=math.sin(angle),math.cos(angle);d=max(a[1] for a in adj)/2+8
  if length<d+4 or obstacles.query(Point(x+d*s,z+d*c),predicate='dwithin',distance=w/2+2).size:break
  rows.append([round(x+d*s+c*w/4,2),round(z+d*c-s*w/4,2),round(angle,5),w,w/2,round(w/4+.86,2),axis%2,name,3])
 if len(rows)==len(adj):
  signals.append(rows);real+=int(observed)
# Inscribe a row of bays inside each available surface parking polygon.
bays=[]
for p in park:
 if covered(p) or p.area<120 or not p.is_valid:continue
 q=p.representative_point();x,z=q.x,q.y
 if not (-6900<x<8830 and -11000<z<2750) or q.distance(streets[roads.nearest(q)])>48:continue
 a,b=list(p.minimum_rotated_rectangle.exterior.coords)[:2]
 yaw=math.atan2(a[1]-b[1],b[0]-a[0]);s,c=math.sin(yaw),math.cos(yaw)
 for count in (8,6,4,2):
  box=Polygon([(x+i*c+j*s,z-i*s+j*c) for i,j in [(-count*1.3,-2.7),(count*1.3,-2.7),(count*1.3,2.7),(-count*1.3,2.7)]])
  if p.contains(box) and not obstacles.query(box,predicate='intersects').size and not roads.query(box,predicate='dwithin',distance=3).size:
   bays.append([round(x,2),round(z,2),round(yaw,4),count]);break
out=dict(palette=palette,tile=tile,tiles=tiles,signals=signals,bays=bays,doors=doors)
(root/'infill/blocks.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')))
summary=dict(sites=len(sites),communities=len(names),lots=len(lots),tiles=len(tiles),doors=counts,parking=len(bays),spaces=sum(b[-1] for b in bays),extraSignals=len(signals),mappedSignals=real)
print(summary)
(root/'infill/blocks-audit.json').write_text(json.dumps(summary,indent=2))
