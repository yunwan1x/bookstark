"""Read the registered regional OSM snapshot. Only game features are exported."""
from extract import base,world,project,osmium,np,sh,json
from collections import Counter
conv=project(4326)
def kind(tags):
 if tags.get('railway') in ('halt','station') and tags.get('station') not in ('subway','light_rail','tram'):return 'station'
 if tags.get('building')=='train_station' or tags.get('railway')=='platform' and tags.get('subway')!='yes':return 'platform'
 if tags.get('railway')=='rail' and not tags.get('disused'):return 'track'
 if tags.get('leisure') in ('park','garden','playground','water_park') or tags.get('tourism') in ('theme_park','zoo'):return 'park'
 if tags.get('tourism')=='attraction' and '乐园' in tags.get('name',''):return 'park'
 if tags.get('place') in ('islet','island'):return 'island'
 if tags.get('waterway') in ('river','canal') and not tags.get('tunnel'):return 'channel'
 if tags.get('natural')=='water' and tags.get('water') not in ('ditch','basin'):return 'water'
 if tags.get('man_made') in ('pier','quay') or tags.get('landuse')=='port' or tags.get('harbour')=='yes' or tags.get('amenity')=='ferry_terminal' or tags.get('industrial')=='port':return 'wharf'
 if tags.get('aeroway') in ('aerodrome','runway','helipad'):return 'airport'
def nearby(a):return a.valid() and 116.97<a.lon<117.51 and 31.6<a.lat<32.03
class Scan(osmium.SimpleHandler):
 def __init__(self):
  super().__init__();self.rows=[]
 def save(self,item,k,xy):
  coords=conv(np.array(xy)).round(1)
  if not world.intersects(sh.Point(coords[0]) if len(coords)==1 else sh.LineString(coords)):return
  tags={s:item.tags[s] for s in ['name','name:zh','railway','station','building','service','railway:traffic_mode','maxspeed','highspeed','usage','bridge','tunnel','layer','leisure','tourism','place','amenity','water','aeroway','landuse','operator','ref','electrified'] if s in item.tags}
  self.rows.append([k,item.id,tags,coords.tolist()])
 def node(self,n):
  if not nearby(n.location) or not n.tags:return
  k=kind(n.tags)
  if k in ('station','park','island','wharf','airport'):self.save(n,k,[(n.location.lon,n.location.lat)])
 def area(self,a):
  if a.from_way():return
  k=kind(a.tags)
  if k not in ('park','water','island'):return
  for ext in a.outer_rings():
   xy=[(p.lon,p.lat) for p in ext if p.location.valid()]
   if len(xy)<4 or not any(116.97<x<117.51 and 31.6<y<32.03 for x,y in xy):continue
   before=len(self.rows)
   self.save(a,k,xy)
   if len(self.rows)>before:
    self.rows[-1][2]['holes']=[conv(np.array([(n.lon,n.lat) for n in ring if n.location.valid()])).round(1).tolist() for ring in a.inner_rings(ext)]
 def way(self,w):
  if len(w.nodes)<2 or not nearby(w.nodes[0].location):return
  k=kind(w.tags)
  if k:self.save(w,k,[(v.lon,v.lat) for v in w.nodes if v.location.valid()])
if __name__=='__main__':
 h=Scan();h.apply_file(str(base/'anhui.osm.pbf'),locations=True,idx='flex_mem')
 print(Counter(p[0] for p in h.rows))
 (base/'hubs.json').write_text(json.dumps(h.rows,ensure_ascii=False))
