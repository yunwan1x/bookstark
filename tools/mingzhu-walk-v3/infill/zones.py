"""Additional inputs for the block generator. Same projection as the footprint bake."""
import osmium, numpy as np, json, collections
from extract import base, project, world
from shapely import Polygon
xy=project(4326)
out=collections.defaultdict(list)
class Land(osmium.SimpleHandler):
 def node(self,n):
  kind=n.tags.get('highway')
  if kind not in ('traffic_signals','bus_stop') or not n.location.valid():return
  x,z=xy(np.array([[n.location.lon,n.location.lat]]))[0]
  if -14002<x<15997 and -18837<z<11162:
   out[kind].append([round(x,1),round(z,1)])
 def way(self,w):
  if len(w.nodes)<4 or w.nodes[0].ref!=w.nodes[-1].ref:return
  kind=w.tags.get('amenity') or w.tags.get('landuse') or w.tags.get('leisure')
  natural=w.tags.get('natural')
  cover=natural if natural in ('wood','scrub','grassland','water','wetland','bare_rock') else w.tags.get('landuse')
  if cover in ('forest','farmland','orchard','grass','meadow','wood','scrub','grassland','water','wetland','bare_rock','reservoir','basin','cemetery'):
   a=w.nodes[0].location
   if a.valid() and 116.97<a.lon<117.51 and 31.59<a.lat<32.04:
    pts=xy(np.array([(p.lon,p.lat) for p in w.nodes if p.location.valid()])).round(1)
    if len(pts)>=4:
     p=Polygon(pts)
     if p.is_valid and p.area>60 and world.intersects(p):
      out['landCover'].append([w.id,cover,pts.tolist()])
  if kind not in ('school','college','university','hospital','industrial','residential','retail','commercial','park','parking','construction'):return
  if kind=='parking' and (w.tags.get('parking','surface')!='surface' or w.tags.get('access') in ('private','no')):return
  a=w.nodes[0].location
  if not a.valid() or not(116.97<a.lon<117.51 and 31.59<a.lat<32.04):return
  pts=xy(np.array([(p.lon,p.lat) for p in w.nodes if p.location.valid()])).round(1)
  if len(pts)<4:return
  p=Polygon(pts)
  if p.is_valid and p.area>60 and world.intersects(p):
   out['lots'].append([w.id,kind,w.tags.get('name',''),pts.tolist()])
Land().apply_file(str(base/'anhui.osm.pbf'),locations=True,idx='flex_mem')
(base/'zones.json').write_text(json.dumps(out,ensure_ascii=False))
print({k:len(v) for k,v in out.items()})
