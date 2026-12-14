"""Extract candidate vectors in metres from the public datasets. Run with python 3.12."""
import os, json, pathlib, collections, math, sys
import shapely as sh, shapefile, numpy as np, pyproj, osmium
base=pathlib.Path(os.environ.get('GIS_DIR','/tmp/mz3103'))
world=sh.box(-14002.63,-18837.09,15997.37,11162.91)
def project(crs):
 tr=pyproj.Transformer.from_crs(crs,32650,always_xy=True)
 def convert(xy):
  x,y=tr.transform(xy[:,0],xy[:,1])
  return np.column_stack((x-521002.63,3516162.91-y))
 return convert
if 'houses' in sys.argv:
 conv=project(3857)
 r=shapefile.Reader(str(base/'anhui/processed_hefei20220919_all'))
 polygons=[];heights=[];uses=[]
 for sr in r.iterShapeRecords():
  shape=sr.shape
  a=conv(np.asarray(shape.points))
  if not (-14100<a[0,0]<16100 and -18900<a[0,1]<11200):continue
  ends=list(shape.parts)+[len(a)]
  p=max([sh.Polygon(a[i:j]) for i,j in zip(ends,ends[1:]) if j-i>=4],key=lambda g:g.area,default=None)
  if p is None or not sh.contains(world,p) or p.area<32:continue
  p=p.simplify(.85)
  if not p.is_valid:continue
  polygons.append(p);heights.append(sr.record[1] or 0);uses.append(sr.record[2])
 np.savez(base/'houses.npz',poly=sh.to_wkb(polygons),heights=heights,uses=uses)
 print(len(polygons),collections.Counter(uses).most_common(15))
if 'ways' in sys.argv:
 conv=project(4326)
 class Ways(osmium.SimpleHandler):
  def __init__(self):
   super().__init__();self.rows=[]
  def way(self,w):
   tags=w.tags
   if len(w.nodes)<2 or not ('highway' in tags or 'building' in tags or 'railway' in tags or 'waterway' in tags or tags.get('natural') in ('water','wetland','wood') or tags.get('leisure')=='park' or 'aeroway' in tags):return
   a=w.nodes[0].location
   if not a.valid() or not(116.99<a.lon<117.5 and 31.60<a.lat<32.03):return
   coords=conv(np.array([(v.lon,v.lat) for v in w.nodes if v.location.valid()]))
   if len(coords)<2 or not sh.intersects(world,sh.LineString(coords)):return
   self.rows.append([w.id,dict(tags),coords.round(1).tolist()])
 h=Ways();h.apply_file(str(base/'anhui.osm.pbf'),locations=True,idx='flex_mem')
 print(len(h.rows),collections.Counter(t.get('highway') for _,t,p in h.rows).most_common(28))
 (base/'ways.json').write_text(json.dumps(h.rows,ensure_ascii=False))
