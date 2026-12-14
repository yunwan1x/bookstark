"""Validate shipped 3D outlines and polylines after snapping and binary quantization."""
import json,struct
import shapely as s
from shapely.geometry import LineString,Polygon
import numpy as np
from extract import base
from pathlib import Path
here=Path(__file__).resolve().parent
read=lambda path:json.loads(path.read_text())
old=read(base/'district.json')
state=read(base/'base.json')
ground=read(here/'ground.json')
tr=read(here/'transport.json')
data=(here/'flight.bin').read_bytes()
magic,roads,house=struct.unpack_from('<4sII',data)
assert magic==b'MZ03'
cursor=12
def points(n):
 global cursor
 p=np.frombuffer(data,'<u2',2*n,cursor).reshape(n,2)*.5-[14003,18838]
 cursor+=4*n
 return p
outer=[];air=[]
for i in range(roads):
 w,n=struct.unpack_from('<BH',data,cursor);cursor+=3
 air.append(LineString(points(n)))
for i in range(house):
 h,f,n=struct.unpack_from('<HBB',data,cursor);cursor+=4
 outer.append(Polygon(points(n)))
assert cursor==len(data)
houses=[Polygon(r) for _,_,r in ground['houses']]+outer
guard=s.STRtree(houses)
i,j=guard.query(houses,predicate='intersects')
original=[Polygon(r) for r in state['solids'] if len(r)>=4]
streets=[LineString(row[5]) for row in ground['roads']]
checks={'duplicate':int((i<j).sum()),'invalid':int(sum(~s.is_valid(houses)))}
def cross(k,lines):
 a,b=guard.query(lines,predicate='intersects')
 checks[k]=len(a)
 print(k,len(a),'first',a[:3],b[:3])
cross('oldBuildings',original)
cross('oldRoads',[LineString(r[5]) for r in old['features'] if r[0]=='road' and len(r[5])>1])
cross('newRoads',streets)
cross('airRoads',air)
cross('decks',[LineString(d[-1]) for d in tr['decks']])
cross('rail',[LineString(d[-1]) for d in tr['rail']])
cross('water',[LineString(d[-1]) for d in tr['rivers']])
checks['roadOldBuilding']=len(s.STRtree(original).query(streets,predicate='intersects')[0])
print('checks',checks)
report={'checks':checks,'houses':len(houses),'ground':len(ground['houses']),'urban':len(streets),'km':round(sum(s.length(streets)),1)/1000,'air':roads,
 'outerKm':round(sum(s.length(air))/1000,1),'signs':len(ground['signs']),'transport':{k:len(v) for k,v in tr.items()}}
(here/'audit.json').write_text(json.dumps(report,indent=2))
assert not any(checks.values())
