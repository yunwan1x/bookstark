"""Street-facing one-storey shop rows in vacant setbacks of urban plots.
All coordinates are in game metres. Don't invent parcels in the countryside.
A continuous run can be split by access aisles or rejected one unit at a time.
"""
import json, math, zlib
from collections import Counter, defaultdict
import numpy as np
import shapely as sh
from shapely.geometry import LineString,Point,Polygon
from scipy.spatial import cKDTree
from blocks import (root,read,lots,uses,park,features,district,obstacles,mask,
                    survey,palette,doors,covered)
from scripts.pack_buildings import category

def save(out):
 counts=Counter()
 for key,typ,*fields in survey:
  seed=zlib.crc32(key.encode())
  units=out['shops'].get(str(seed),out['shops'].get(seed,[]))
  if not units:continue
  n=len(units)
  counts[palette[doors[seed][0]]]+=n
  counts['homeUnits' if category(typ,fields[0],fields[1],seed)==0 else 'otherUnits']+=n
 rows=out['arcades']
 report=dict(blocks=len(out['shops']),bays=sum(map(len,out['shops'].values())),zones=counts,
   crossings=len(out['walks']),rows=len(rows),arcades=sum(len(r[4]) for r in rows),
   longWalls=sum(len(v)>6 for v in out['shops'].values()),maxWall=max(map(len,out['shops'].values())))
 (root/'infill/streetscape.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')))
 (root/'infill/streetscape-audit.json').write_text(json.dumps(report,indent=2))
 print(report,flush=True)

def axes(x,z,s,c,half,back,front):
 return Polygon([(x+c*u+s*v,z-s*u+c*v) for u,v in [(-half,back),(half,back),(half,front),(-half,front)]])

def perimeter(out,retail):
 # First reserve the actual street envelopes and every crossing, queue,
 # ground footway, driveway, bike rack and stop. Keep tree trunks clear.
 # Mark only non-surveyed legacy facades outside all protected polygons.
 out['refit']=[[math.floor(x*100+.5),math.floor(z*100+.5)] for x,z,_,w,t,_,area,confirmed in retail['shops']
    if t=='infill' and not area and not confirmed and not covered(Point(x,z).buffer(w*.5+.45))]
 campus=read(root/'src/assets/campus.json')
 keep=[*park,*[a for a,t in zip(lots,uses) if t not in ('home','business')]]
 keep.extend(LineString(p[2]).buffer(3.75,quad_segs=2) for p in campus['graph'] if len(p[2])>1)
 keep.extend(Point(*p[:2]).buffer(4.2) for p in survey_entries(survey))
 keep.extend(Point(*p[:2]).buffer(8) for p in retail['signals']+retail['stops'])
 keep.extend(Point(x,z).buffer(n*.49+2.6) for x,z,n in retail['stands'])
 keep.extend(axes(x,z,math.sin(y),math.cos(y),2,-l-1,l+1) for x,z,y,l in retail['lines'])
 keep.extend(axes(x,z,math.sin(y),math.cos(y),w/2+1,-.8,4) for x,z,y,w,*_ in retail['shops'])
 keep.extend(axes(x,z,math.sin(y),math.cos(y),w/2+5,-4,4) for x,z,y,w in out['walks'])
 # Do not close the route from a wall-mounted door to the public pavement.
 keep.extend(axes(x,z,math.sin(y),math.cos(y),w/2+.35,-1.3,39) for v in out['shops'].values() for x,z,y,w in v)
 setbacks={'primary':12.4,'secondary':11.5,'tertiary':10.3,'unclassified':6.3,
           'residential':6.2,'living_street':5.6,'pedestrian':5.4}
 sources=[]
 for layer,key,name,kind,level,path in features:
  if len(path)<2 or layer not in ('road','rail','railway'):continue
  tags=district['roadDetails'].get(key,{})
  if level<0 or tags.get('tunnel')=='yes':continue
  half=float(tags.get('width') or {'primary':9,'secondary':8,'tertiary':7,'footway':2,'path':2,'cycleway':3}.get(kind,5.2))*.5
  seg=LineString(path)
  keep.append(seg.buffer(half+(2 if layer=='road' and not level else 6),quad_segs=2))
  if layer!='road' or level or kind not in setbacks or tags.get('bridge')=='yes' or tags.get('junction')=='roundabout' or tags.get('access') in ('no','private'):continue
  # Merge very short nearly collinear OSM edges without straightening bends.
  coords=list(seg.simplify(.42,preserve_topology=False).coords)
  for j,((x,z),(u,v)) in enumerate(zip(coords,coords[1:])):
   length=math.hypot(u-x,v-z)
   if length<5.2:continue
   sources.append([key,j,name or '支路',kind,x,z,(u-x)/length,(v-z)/length,length,half+setbacks[kind]])
 secure=sh.STRtree(keep)
 # Infer a missing outer boundary only along a street with several buildings
 # on its inner side. Explicit park/industrial/education use always wins.
 homes=np.array([[d[8],d[9]] for d in survey if not d[7] and category(d[1],d[2],d[3],zlib.crc32(d[0].encode())) in (0,1,2)])
 homeTree=cKDTree(homes)
 # Array queries keep the district pass independent of frame rate and RAM.
 parcels=sh.STRtree([p for p,t in zip(lots,uses) if t in ('home','business')])
 parcelUse=np.array([t for t in uses if t in ('home','business')])
 garden=cKDTree(np.array([[p[0],p[1]] for p in campus['garden']]))
 plan=[];occupied=defaultdict(list);seen=set()
 reasons=Counter()
 def reserve(field,x,z):
  a,b=math.floor(x/18),math.floor(z/18)
  if any(field.intersects(other) for i in range(a-1,a+2) for j in range(b-1,b+2)
      for other in occupied.get((i,j),())):return False
  occupied[a,b].append(field);return True
 for start in range(0,len(sources),1700):
  trial=[]
  for i,source in enumerate(sources[start:start+1700],start):
   key,j,name,kind,x,z,dx,dz,length,setback=source
   count=max(1,round(length/5.95));w=length/count
   for side in (-1,1):
    # Open longer runs regularly for pedestrians. Mapped gates are reserved above.
    for k in range(count):
     if count>8 and (k+3)%8==0:continue
     t=(k+.5)*w
     trial.append([i,side,k,x+dx*t,z+dz*t,-side*dz,side*dx,w,setback])
  if not trial:continue
  data=np.asarray(trial)
  _,_,_,X,Z,S,C,W,D=data.T
  # Front faces point toward the centreline, footprints extend into the parcel.
  mid=np.array([X-S*(D+3.3),Z-C*(D+3.3)]).T
  ok=np.ones(len(data),dtype=bool);points=sh.points(mid)
  for tree in (mask,obstacles,secure):
   q=np.flatnonzero(ok)
   hit=tree.query(points[q],predicate='intersects')[0]
   ok[q[hit]]=False
  reasons['tested']+=len(trial)
  q=np.flatnonzero(ok)
  if not q.size:continue
  a,b=parcels.query(points[q],predicate='intersects')
  land=np.zeros(len(data),dtype=np.int8)
  if a.size:
   # An interior lane alone does not qualify. When broad landuse polygons
   # overlap smaller lots, a genuine outer edge on any matching lot wins.
   inner=sh.contains_xy(parcels.geometries[b],X[q[a]],Z[q[a]])
   land[q[a[inner]]]=-1
   land[q[a[~inner]]]=np.where(parcelUse[b[~inner]]=='home',1,2)
  q=q[land[q]>=0]
  if not q.size:continue
  near=homeTree.query(mid[q],k=3)[0]
  plausible=(land[q]>0)&(near[:,0]<92)
  missing=(land[q]==0)&(near[:,0]<43)&(near[:,2]<76)
  for ix in np.flatnonzero(plausible|missing):
   idx=q[ix]
   i,side,k,x,z,s,c,w,d=trial[idx]
   key,j,name,kind,*_=sources[i]
   if missing[ix] and kind not in ('primary','secondary','tertiary') and name=='支路':continue
   if missing[ix]:
    # Require buildings behind the shop on THIS side of the street.
    mx,mz=mid[idx]
    if len(homeTree.query_ball_point([mx-s*27,mz-c*27],48))<2:continue
   zone=2 if land[idx]==2 else 1 if land[idx]==1 else 0
   # Edge protection is for a shallow one-storey row, never a perimeter wall.
   depth=(6.4 if zone==1 else 7.25)
   fx=x-s*d;fz=z-c*d
   field=axes(fx,fz,s,c,w/2-.018,-depth-.27,2.48)
   if any(t.query(field,predicate='intersects').size for t in (mask,obstacles,secure)):continue
   if garden.query([fx-s*depth/2,fz-c*depth/2])[0]<math.hypot(depth,w)*.5+.44:continue
   if not reserve(field,fx,fz):continue
   entry=[round(fx+1.22*s,2),round(fz+1.22*c,2),round(math.atan2(s,c),6),round(w-.046,2)]
   if not plan or last!=(i,side,k-1,zone):
    seed=zlib.crc32(f'{key}/{j}/{side}/{k}'.encode())
    while seed in seen:seed=(seed+1)%4294967296
    seen.add(seed)
    plan.append([seed,name,zone,depth,[]])
   plan[-1][-1].append(entry)
   last=(i,side,k,zone)
   reasons[['cluster','residential','commercial'][zone]]+=1
 print('setbacks',reasons,len(plan),flush=True)
 return plan

def survey_entries(rows):
 for r in rows:yield r[8:10]

if __name__=='__main__':
 out=read(root/'infill/streetscape-walls.json')
 out['arcades']=perimeter(out,read(root/'qa-auto/retail-survey.json'))
 save(out)
