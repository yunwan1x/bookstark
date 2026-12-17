"""Derive ground-floor shop bays and unsignalised crossings in game metres.
Run with the same GIS_DIR and interpreter as blocks.py after the campus bake.
No image, network or GIS dependency in the client."""
import math, json, zlib, zipfile
from collections import Counter, defaultdict
import shapely as sh
from shapely.geometry import Point, Polygon, LineString
from blocks import (read, base, root, features, district, g, streets, segmentTypes,
                    mask, survey, obstacles, solid, use, covered, doors, palette)
from scripts.pack_buildings import category, venue_assignments
# Keep the existing rows at their exact locations. Cut only the available
# lengths on either side of their occupied intervals.
with zipfile.ZipFile(root/'bookstark-mingzhu-walk-3.122.0.zip') as source:
 previous={r[0]:r[14] for r in json.loads(source.read('assets/blocks.json')) if len(r)>14}
retail=read(root/'qa-auto/retail-survey.json')
def frontage(x,z,h,w,left=-1.14,right=1.05):
 s,c=math.sin(h),math.cos(h)
 return Polygon([(x+c*u+s*v,z-s*u+c*v) for u,v in [(-w/2,left),(w/2,left),(w/2,right),(-w/2,right)]])
legacy=sh.STRtree([frontage(x,z,h,w+.32,-.4,2.9) for x,z,h,w,*_ in retail['shops']])
prior=sh.STRtree([frontage(*q) for rows in previous.values() for q in rows])
def intervals(length,mid,c,s,rows):
 lo=-length/2+.21;hi=-lo
 occupied=[]
 for x,z,h,w in rows:
  a,b=x-mid.x,z-mid.y
  if abs(a*s+b*c-1.22)<.09 and math.cos(h)*c+math.sin(h)*s>.9999:
   occupied.append((a*c-b*s-w/2-.02,a*c-b*s+w/2+.02))
 for l,r in sorted(occupied)+[(hi,hi)]:
  space=min(l,hi)-lo
  if space>3.69:
   n=max(1,round(space/5.42))
   width=space/n
   for i in range(n):yield lo+(i+.5)*width,width
  lo=max(lo,r)


catalog=read(root/'src/venue-catalog.json')
reserved=venue_assignments(survey,catalog)
dest=read(root/'infill/blocks.json')['doors']
assert dest=={str(k):v for k,v in doors.items()}
yard=sh.STRtree([LineString(r[2]) for r in read(root/'src/assets/campus.json')['graph']])
anchors=sh.STRtree([Point(d[8],d[9]) for d in survey])
segments=[];half=[];classes=[];labels=[];nodes=defaultdict(list)
for layer,key,name,t,level,path in features:
 if layer!='road' or level!=0 or len(path)<2:continue
 info=district['roadDetails'].get(key,{})
 if t not in ('primary','secondary','tertiary','residential','unclassified','living_street','pedestrian'):continue
 if info.get('bridge')=='yes' or info.get('tunnel')=='yes' or info.get('access') in ('no','private') or info.get('junction')=='roundabout':continue
 width=float(info.get('width') or {'primary':9,'secondary':8,'tertiary':7}.get(t,5.2))
 for a,b in zip(path,path[1:]):
  edge=LineString([a,b])
  if edge.length<.15:continue
  i=len(segments);segments.append(edge);half.append(width/2);classes.append(t);labels.append(name)
  if t=='pedestrian':continue
  for p,q in [(a,b),(b,a)]:nodes[tuple(p)].append((i,q,key,name,info.get('oneway')))
roads=sh.STRtree(segments)
rings={k:pts for typ,k,_,_,_,pts in features if typ=='building'}
for h,f,pts in g['houses']:
 x,z=pts[0];rings['i%d_%d'%(math.floor(x*10+.5),math.floor(z*10+.5))]=pts
shops={k:list(v) for k,v in previous.items()};counts=Counter()
# A sparse index also catches overlapping infill outlines from different sources.
allocated=defaultdict(list)
def claim(field,x,z):
 cell=(math.floor(x/12),math.floor(z/12))
 u,v=cell
 if any(field.intersects(other) for i in range(u-1,u+2) for j in range(v-1,v+2)
        for other in allocated.get((i,j),())):return False
 allocated[cell].append(field)
 return True

# Consider every public-facing wall, including the corners of housing estates.
# A yard lane alone cannot attract a shop. Reject intervening walls and water.
for key,name,typ,family,h,area,road,custom,x,z,yaw,offset,width in survey:
 seed=zlib.crc32(key.encode())
 if custom or key in reserved or key not in rings or seed not in doors or doors[seed][1]:continue
 kind=category(name,typ,family,seed)
 if kind not in (0,1,2) or h<3.7 or area<65 or typ in ('dormitory','house','detached','garage','garages'):continue
 zone=palette[doors[seed][0]]
 if zone in ('works','school','hospital','industry','park'):continue
 shape=Polygon(rings[key])
 if not shape.is_valid or covered(shape):continue
 outline=list(sh.orient_polygons(shape,exterior_cw=False).exterior.coords)
 if not roads.query(shape,predicate='dwithin',distance=43).size:continue
 old=previous.get(seed,[])
 candidates=[]
 for (a,b),(A,B) in zip(outline,outline[1:]):
  length=math.hypot(A-a,B-b)
  if length<4.14:continue
  # Positive v is the outside of this wall.
  s=(B-b)/length;c=(a-A)/length
  mid=Point((a+A)/2,(b+B)/2)
  links=roads.query(mid,predicate='dwithin',distance=43)
  if not links.size:continue
  def near(i):
   edge=segments[i]; q=edge.interpolate(edge.project(mid)); dist=q.distance(mid)
   ahead=(q.x-mid.x)*s+(q.y-mid.y)*c
   if ahead<max(half[i]+2.8,.80*dist):return
   if dist> (43 if classes[i] in ('primary','secondary','tertiary') else 29):return
   return dist,i
  valid=[r for r in map(near,links) if r]
  if not valid:continue
  dist,i=min(valid)
  if zone=='home' and classes[i] in ('residential','living_street') and dist>22:continue
  # Test the sight line per bay. A driveway or a tree opposite a
  # long wall must not remove the storefronts on its other end.
  def pos(u,v):return (mid.x+u*c+s*v,mid.y-u*s+v*c)
  for u,w in intervals(length,mid,c,s,old):
   X,Z=pos(u,1.22)
   ray=LineString([pos(u,.55),pos(u,dist-half[i])])
   if obstacles.query(ray,predicate='intersects').size:continue
   if abs(u)>9:
    t=segments[i]
    if t.distance(Point(X,Z))>dist+1.5:continue
   # Preserve the full residential lobby trim, and any existing unit door.
   if abs((x-X)*s+(z-Z)*c)<2.6 and abs((x-X)*c-(z-Z)*s)<min(width*.5,5)+w*.5+.28:continue
   field=Polygon([pos(u+du,v) for du,v in [(-w/2,.10),(w/2,.10),(w/2,2.35),(-w/2,2.35)]])
   if covered(field) or obstacles.query(field,predicate='intersects').size:continue
   if anchors.query(field,predicate='dwithin',distance=1.7).size or yard.query(field,predicate='dwithin',distance=2.05).size:continue
   if any(segments[k].distance(field)<half[k]+.5 for k in roads.query(field,predicate='dwithin',distance=18)):continue
   if prior.query(field,predicate='intersects').size or legacy.query(field,predicate='intersects').size or not claim(field,X,Z):continue
   candidates.append((round(dist,3),[round(X,2),round(Z,2),round(math.atan2(s,c),5),round(w-.035,2)]))
 if candidates or old:
  plan=old+[r[1] for r in sorted(candidates,key=lambda r:r[0])]
  shops[seed]=plan; counts[zone]+=len(plan);counts['homeUnits' if kind==0 else 'otherUnits']+=len(plan)
print('shop walls',len(shops),counts,flush=True)
assert all(shops[k][:len(v)]==v for k,v in previous.items())

# Add markings to open, orthogonal street junctions without a signal model.
# Leave historic sites, dual-carriageway intersections and highway ramps alone.
existing=read(base/'base.json')['sites']
signals=sh.STRtree([Point(*p[:2]) for p in existing]+[Point(*arm[:2]) for row in read(root/'infill/blocks.json')['signals'] for arm in row])
walks=[];used=defaultdict(list)
for (x,z),legs in sorted(nodes.items()):
 if len(legs) not in (3,4) or len({leg[2] for leg in legs})<2:continue
 if not any(leg[3] for leg in legs) or any(leg[4] in ('yes','1','-1','true') for leg in legs):continue
 p=Point(x,z)
 if covered(p.buffer(17)) or signals.query(p,predicate='dwithin',distance=35).size:continue
 if any(segments[i].length<13 or not 2.25<=half[i]<=8.2 for i,*_ in legs):continue
 angles=[math.atan2(a-x,b-z) for _,(a,b),*_ in legs]
 if len({round((a-angles[0])*2/math.pi)%4 for a in angles})!=len(legs) or any(abs(math.sin(2*(a-angles[0])))>.49 for a in angles):continue
 for angle,(i,q,_,_,_) in zip(angles,legs):
  s,c=math.sin(angle),math.cos(angle);d=max(half[j] for j,*_ in legs)+3.25
  X,Z=x+s*d,z+c*d;w=half[i]*2
  if segments[i].length<d+4:continue
  span=LineString([(X+c*(w/2+1),Z-s*(w/2+1)),(X-c*(w/2+1),Z+s*(w/2+1))])
  if covered(span) or obstacles.query(span,predicate='dwithin',distance=1.6).size:continue
  if any(segments[k].distance(span)<half[k]+1.6 for k in roads.query(span,predicate='dwithin',distance=20) if k!=i):continue
  u,v=math.floor(X/16),math.floor(Z/16)
  if any((a-X)**2+(b-Z)**2<8**2 for di in range(u-1,u+2) for dj in range(v-1,v+2) for a,b in used[di,dj]):continue
  used[u,v].append((X,Z));walks.append([round(X,2),round(Z,2),round(angle,5),round(w,2)])
print('unsignalised crossings',len(walks))
out={'shops':shops,'walks':walks}
(root/'infill/streetscape-walls.json').write_text(json.dumps(out,separators=(',',':')))
from arcades import perimeter,save
out['arcades']=perimeter(out,retail)
save(out)
