"""Street equipment from actual mapped surface junctions and parking lots."""
import math
from collections import defaultdict
from shapely.geometry import LineString, Point, Polygon
from scipy.spatial import cKDTree

def furniture(roads,detail,clear,outer,streets,zones):
 walks=[];signals=[];bays=[];signs=[]
 lamps=cKDTree(zones['traffic_signals'])
 arms=defaultdict(list);named=set();used=[]
 for _,key,name,typ,_,points in roads:
  if not key.startswith('rim-') or typ not in ('primary','secondary','tertiary','residential','unclassified'):continue
  tags=detail[key];w=tags['width']
  for a,b in zip(points,points[1:]):
   length=math.dist(a,b)
   if length<.5:continue
   for p,q in ((a,b),(b,a)):
    angle=math.atan2(q[0]-p[0],q[1]-p[1])
    arms[tuple(p)].append((angle,w,length,name,tags.get('oneway') in ('yes','true','1','-1')))
   if not name or length<78 or typ=='residential' or name in named:continue
   s,c=math.sin(angle),math.cos(angle)
   x,z=(a[0]+b[0])*.5+(w*.5+2)*c,(a[1]+b[1])*.5-(w*.5+2)*s
   if clear(Point(x,z),1.2) and len(streets.query(Point(x,z),'dwithin',distance=w*.5+1.33))==0:
    signs.append([round(x,2),round(z,2),round(angle,4),name]);named.add(name)
 for (x,z),legs in sorted(arms.items()):
  if len(legs) not in (3,4) or not outer.contains(Point(x,z)):continue
  if min(r[1] for r in legs)<4.5 or max(r[1] for r in legs)>18 or min(r[2] for r in legs)<12:continue
  if len({round((a-legs[0][0])*2/math.pi)%4 for a,*_ in legs})!=len(legs):continue
  if any(abs(math.sin(2*(a-legs[0][0])))>.55 for a,*_ in legs):continue
  if any((x-X)**2+(z-Z)**2<38**2 for X,Z in used):continue
  radius=max(r[1] for r in legs)/2
  light=lamps.query((x,z))[0]<25 or radius>=4 and min(l[1] for l in legs)>=7
  rows=[];marks=[]
  for angle,w,length,name,one in legs:
   d=radius+8;s,c=math.sin(angle),math.cos(angle)
   if not one and name and light and length>=d+4 and clear(Point(x+d*s,z+d*c),w/2+2):
    rows.append([round(x+d*s+c*w/4,2),round(z+d*c-s*w/4,2),round(angle,5),w,w/2,round(w/4+.86,2),round((angle-legs[0][0])*2/math.pi)%2,name,3])
   X,Z=x+s*(radius+3.25),z+c*(radius+3.25)
   line=LineString([(X+c*w*.5,Z-s*w*.5),(X-c*w*.5,Z+s*w*.5)])
   if w<=16.4 and length>=radius+7 and clear(line,1.65):
    marks.append([round(X,2),round(Z,2),round(angle,5),w])
  if len(rows)==len(legs) and len({r[7] for r in rows})>1:signals.append(rows)
  else:walks.extend(marks)
  if marks or rows:used.append((x,z))
 for _,kind,_,ring in zones['lots']:
  if kind!='parking' or len(ring)<4:continue
  poly=Polygon(ring)
  if not poly.is_valid or poly.area<110 or not outer.contains(poly):continue
  p=poly.representative_point();x,z=p.x,p.y
  r=streets.geometries[streets.nearest(p)]
  if p.distance(r)>36 or not clear(LineString([p,r.interpolate(r.project(p))]),2.5):continue
  a,b=list(poly.minimum_rotated_rectangle.exterior.coords)[:2]
  yaw=math.atan2(a[1]-b[1],b[0]-a[0]);c,s=math.cos(yaw),math.sin(yaw)
  for n in (8,6,4,2):
   box=Polygon([(x+c*u+s*v,z-s*u+c*v) for u,v in ((-n*1.3,-2.7),(n*1.3,-2.7),(n*1.3,2.7),(-n*1.3,2.7))])
   if poly.contains(box) and clear(box,1.35) and not len(streets.query(box,'dwithin',distance=3.5)):
    bays.append([round(x,2),round(z,2),round(yaw,4),n]);break
 print('walks/signals/signs/parking spaces',len(walks),len(signals),len(signs),sum(b[-1] for b in bays))
 return dict(walks=walks,signals=signals,signs=signs,bays=bays)
