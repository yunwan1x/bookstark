"""Bake the shared game layer and an independent offline inspection dataset."""
from pathlib import Path
import json, os, zlib, base64, struct, gzip
import numpy as np
import rasterio as rio
from rasterio.warp import reproject, Resampling
from rasterio.features import rasterize
from shapely.affinity import rotate
from shapely.geometry import Polygon, LineString, Point, shape, box
from scipy.ndimage import gaussian_filter, convolve, binary_dilation, label

root = Path(__file__).resolve().parents[1]
source=Path(os.environ.get('COVER_DIR','/tmp/mz3115/cover'))
base=Path(os.environ.get('GIS_DIR','/tmp/mz3115/gis'))
out=root/'qa-cover'
out.mkdir(exist_ok=True)
read=lambda p: json.loads(Path(p).read_text())
with rio.open(base/'mz3101-sentinel.tif') as f:
    tr, crs, size=f.transform,f.crs,f.shape
assert size==(3000,3000) and tr.a==10 and tr.e==-10 and crs.to_epsg()==32650
item=read(source/'item.json')
assert item['id']=='S2A_50SNA_20251009_0_L2A' and item['properties']['earthsearch:boa_offset_applied']
def grid(name,bilinear=False):
    with rio.open(source/(name+'.tif')) as f:
        dest=np.empty(size,np.float32 if bilinear else f.dtypes[0])
        reproject(rio.band(f,1),dest,dst_transform=tr,dst_crs=crs,
                  resampling=Resampling.bilinear if bilinear else Resampling.nearest)
        return dest

def cells(a):
    return a.reshape(150,20,150,20).transpose(0,2,1,3).reshape(150,150,400)

def share(mask):
    return np.rint(cells(mask).mean(axis=2)*100).astype('uint8')

wc=grid('wc')
assert np.all(wc>0)
red,nir=grid('B04').astype('float32'),grid('B08').astype('float32')
scl=grid('SCL')
clear=np.isin(scl,[4,5,6]) & (red+nir>0)
ndvi=(nir-red)/np.maximum(nir+red,1)
del red,nir
# Local height variation is a screening signal only. A DSM contains roofs and crowns.
elev=gaussian_filter(grid('dem',True),sigma=2)
p05,p95=np.percentile(cells(elev),[5,95],axis=2)
relief=np.clip(np.rint(p95-p05),0,255).astype('uint8')
del elev
world=rio.Affine(10,0,tr.c-521002.63,0,10,3516162.91-tr.f)
district=read(base/'district.json')
g=read(root/'infill/ground.json')
# Burn all exclusions in the *same* projection as the satellite. A touched
# 10 m cell is held out in full. The trees never jitter beyond their cell.
zones=read(base/'zones.json')
def raster(shapes):
    return rasterize(shapes,out_shape=size,transform=world,all_touched=True,dtype='uint8')
def mask():
    tags={**district['roadDetails'],**g['details']}
    for k,key,name,t,h,pts in district['features']+g['roads']:
        if k=='road' and len(pts)>1:
            attrs=tags.get(key,{})
            try:w=float(attrs.get('width') or 3.25*float(attrs.get('lanes',0)))
            except ValueError:w=0
            margin={'motorway':22,'trunk':23,'primary':24,'secondary':17,'tertiary':13,'footway':4,'path':4}.get(t,8)
            yield LineString(pts).buffer(max(margin,w/2+5),quad_segs=3)
        if k in ('building','water') and len(pts)>3:yield Polygon(pts).buffer(3,quad_segs=2)
        if k=='land' and t in ('railway','recreation_ground','construction','religious') and len(pts)>3:yield Polygon(pts)
    for _,_,w,pts in read(out/'roads.json'):
        if len(pts)>1:yield LineString(pts).buffer(w/2+5,quad_segs=3)
    for h,t,pts in g['houses']:yield Polygon(pts).buffer(3,quad_segs=2)
    for pts in g['water']:yield Polygon(pts).buffer(3)
    for d in read(base/'footprints.json'):yield Polygon(d['points']).buffer(3,quad_segs=2)
    survey=read(base/'base.json')
    for ring in survey['solids']:
        if len(ring)>=3:yield Polygon(ring).buffer(3,quad_segs=2)
    for row in survey['boxes']:
        x,z,w,d,h,y,yaw,*rest=row+[0,0]
        yield rotate(box(x-w,z-d,x+w,z+d),-yaw,use_radians=True).buffer(3)
    for k,x,z in survey['points']:
        if isinstance(x,(float,int)) and isinstance(z,(float,int)):yield Point(x,z).buffer(12)
    for d in read(root/'base/assets/site-map.json'):yield shape(d['geometry']).buffer(7)
    for _,t,_,pts in zones['lots']:
        if t!='park':yield Polygon(pts)
    for _,t,pts in zones['landCover']:
        if t in ('water','wetland','bare_rock','reservoir','basin','cemetery'):yield Polygon(pts).buffer(4)
    for _,t,pts,*extra in district['ecology']['surfaces']:
        if t=='water':yield Polygon(pts).buffer(4)
    for _,x,z,*_ in read(root/'infill/guide-data.json')['tolls']:yield Point(x,z).buffer(150)
    trn=read(root/'infill/transport.json')
    for key in ('decks','rail','rivers'):
        for row in trn[key]:
            if len(row[-1])>1:yield LineString([v[:2] for v in row[-1]]).buffer(15)
    for _,_,pts,*extra in read(root/'src/assets/campus.json')['graph']:
        if len(pts)>1:yield LineString(pts).buffer(6,quad_segs=2)
    from street_context import landmarks
    yield from landmarks(district)
# Clip against the actual packed flight vectors, including features beyond
# the walking boundary. Half-metre integer coordinates match flight-city.js.
def flights():
    data=(root/'infill/flight.bin').read_bytes()
    sig,n,m=struct.unpack_from('<4sII',data)
    assert sig==b'MZ03'
    pos=12
    for i in range(n+m):
        if i<n:
            width,count=struct.unpack_from('<BH',data,pos);pos+=3
        else:
            _,_,count=struct.unpack_from('<HBB',data,pos);pos+=4
        a=np.frombuffer(data,dtype='<u2',count=count*2,offset=pos).reshape(-1,2)*.5- [14003,18838]
        pos+=count*4
        if i<n:yield LineString(a).buffer(width/10+4,quad_segs=2)
        elif count>=3:yield Polygon(a).buffer(3,quad_segs=2)
    assert pos==len(data)
def landuse():
    # A mapped park overrides a historical crop pixel. A mismatch between
    # woodland and farm use is rendered as low vegetation, never guessed.
    for _,t,pts in zones['landCover']:
        if t in ('farmland','orchard'):yield Polygon(pts),2
        elif t in ('wood','forest'):yield Polygon(pts),1
        elif t in ('grass','meadow','grassland','scrub'):yield Polygon(pts),3
    for _,t,_,pts in zones['lots']:
        if t=='park':yield Polygon(pts),4
    for k,_,_,t,_,pts in district['features']:
        if k=='park' and len(pts)>=3:yield Polygon(pts),4
keep=raster((p,1) for p in mask() if not p.is_empty)>0
keep|=raster((p,1) for p in flights() if not p.is_empty)>0
use=raster(landuse())
# 2021 class and 2025 snapshot must agree before suggesting a new grove.
# A harvested field can have low NDVI. Keep it for review, never promote it to forest.
candidates=clear & (ndvi>=.42) & ~keep & (scl==4)
vegetated=clear & (scl==4)
mean=cells(np.where(vegetated,ndvi,0)).sum(axis=2)/np.maximum(1,cells(vegetated).sum(axis=2))
summary=np.stack([share(wc==k) for k in [10,30,40,50,80]]+[share(vegetated),np.rint(mean*100).clip(0,100),relief,share(keep),
    share(candidates&(wc==10)),share(candidates&(wc==40)),share(candidates&(wc==30)),share(clear)],axis=2).astype('uint8')
assert summary.shape==(150,150,13)
# Relative vigour is ranked within each cover class. It is not a tree count.
# Estimate an axis only where smoothed NDVI has a coherent crop texture.
vigour=np.zeros(size,dtype='uint8')
for k in (10,30,40):
    chosen=candidates & (wc==k)
    cuts=np.quantile(ndvi[chosen],[.25,.5,.75])
    vigour[chosen]=1+np.digitize(ndvi[chosen],cuts)
    print('NDVI quartiles',k,np.round(cuts,3))
gy,gx=np.gradient(gaussian_filter(np.where(clear,ndvi,0),sigma=1.1))
eligible=(wc==40) & candidates
total=lambda v:cells(v*eligible).sum(axis=2)
a,b,d=total(gx**2),total(gx*gy),total(gy**2)
coherence=np.hypot(a-d,2*b)/(a+d+1.e-8)
angles=np.rint((np.degrees(np.arctan2(2*b,a-d))/2+90)%180).astype('uint8')
angles[(coherence<.33)|(share(eligible)<15)]=255
print('Directional samples',int((angles!=255).sum()))
def enc(a):return base64.b64encode(zlib.compress(a.tobytes(),9)).decode()
def cell(x,z):return int((z-world.f)//200)*150+int((x-world.c)//200)
def where(i):return [round(world.c+200*(i%150)+100),round(world.f+200*(i//150)+100)]
def show(i):
    v=summary.reshape(-1,13)[i].tolist()
    print(i,where(i),v)
    return v
forest=cell(*district['dashuMap']['peak'][:2])
print('peak',district['dashuMap']['peak'])
show(forest)
positions=np.arange(22500); r=summary.reshape(-1,13)
xs=world.c+(positions%150)*200+100;zs=world.f+(positions//150)*200+100
for cat in [9,10,11]:
    good=np.nonzero((r[:,cat]>=65)&(r[:,12]>90))[0]
    if good.size:show(good[np.argmin(np.hypot(xs[good],zs[good]))])
for k in (10,30,40):
    print(k,round((wc==k).sum()/10000,2),'km2',round(((wc==k)&candidates).sum()/10000,2),'screened')
print('NDVI percentiles',np.percentile(ndvi[clear],[5,50,95]),'valid',round(clear.mean()*100,2))
print('overlap',int((candidates&keep).sum()))
from extent import ground
inside=rasterize([(ground,1)],out_shape=size,transform=world,dtype='uint8')>0
# Packed values: 0 retain existing scene, 1..4 canopy, 5..8 crop, 9..12
# meadow. Require local support from at least two other similar neighbours.
cover=np.zeros(size,dtype='uint8')
for k,v in [(10,1),(40,2),(30,3)]:
    hits=(wc==k)&(vigour>0)
    support=convolve(hits.astype('uint8'),np.ones((3,3),dtype='uint8'),mode='constant')
    cover[hits&(support>=3)]=v
    cover[hits&(support<3)]=3
cover[((cover==1)&np.isin(use,[2,3]))|((cover==2)&np.isin(use,[1,3,4]))]=3
# Exclude isolated historical cropland in a dense built-up block.
built=share(wc==50)
cover[(cover==2)&(use!=2)&(built.repeat(20,0).repeat(20,1)>50)]=3
angles[share(cover==2)<15]=255
packed=np.where(cover,(cover-1)*4+vigour,0).astype('uint8')
# Only group *existing canopy pixels*. Habitat never promotes water, lawns
# or built pixels into trees. High nibble indexes hefei.woodlands in city-kit.
def expand(a):return a.repeat(20,0).repeat(20,1)
def mapped_water():
    for _,t,pts in zones['landCover']:
        if t in ('water','reservoir'):yield Polygon(pts),1
    for k,_,_,_,_,pts in district['features']:
        if k=='water' and len(pts)>2:yield Polygon(pts),1
    for pts in g['water']:yield Polygon(pts),1
water=(scl==6)|((wc==80)&~vegetated)|(raster(mapped_water())>0)
y,x=np.ogrid[-5:6,-5:6]
shore=binary_dilation(water,structure=x*x+y*y<=25)
wood=cover==1
# Common broadleaf, urban park, wooded hills, then wet margins.
habitat=np.zeros_like(cover)
habitat[wood&((use==4)|((use!=1)&expand(built>=24)))]=1
habitat[wood&(use!=4)&expand((relief>=11)&(built<=15)&(share(wc==10)>=28))]=2
habitat[wood&shore]=3
packed|=habitat<<4
# Connected fields share a single row direction, even where a 200 m
# estimation window or a 100 m game tile cuts through the field.
fields,count=label(cover==2)
def plot_sum(v):return np.bincount(fields.ravel(),weights=v.ravel(),minlength=count+1)
xx,xz,zz=plot_sum(gx*gx),plot_sum(gx*gy),plot_sum(gy*gy)
support=np.bincount(fields.ravel())
valid=(np.hypot(xx-zz,2*xz)>.33*(xx+zz))&(support>=30)
valid[0]=False
angle=np.degrees(np.arctan2(2*xz,xx-zz))/2+90
# Where orientation is unknown, use one fixed local variation per patch.
angle[~valid]=(np.arange(count+1)[~valid]*31%3-1)*12
angle_code=(np.rint(angle/12).astype('int32')%15+1).astype('uint8')
angle_code[0]=0
packed|=angle_code[fields]<<4
# The comparison view reads the same final classifications as the game.
for i,k in enumerate([1,2,3]):summary[:,:,9+i]=share(cover==k)
(out/'study.json').write_text(json.dumps({'cells':enc(summary),'land':enc(wc),'strength':enc(packed),'axis':enc(angles)},separators=(',',':')))
assert not np.any(packed[keep]) and not np.any(packed[~candidates])
# GLO-30 local relief is a habitat parameter, not a second copy of the
# existing terrain. Preserve all surveyed heights (especially roads).
raw=struct.pack('<4sHHdd',b'MZC2',size[0],10,round(world.c,2),round(world.f,2))+packed.tobytes()+relief.tobytes()
blob=gzip.compress(raw,compresslevel=9,mtime=0)
(root/'infill/cover.bin').write_bytes(blob)
stats=dict(origin=[round(world.c,2),round(world.f,2)],size=size[0],step=10,bytes=len(blob),terrainArea=round(ground.area/1e6,2),
    protectedPixels=int(keep.sum()),overlaps=int(np.sum(keep&(packed>0))),fields=int(count),estimatedAxes=int(valid.sum()),orientedCropCells=int(support[valid].sum()),
    parkCrops=int(((cover==2)&(use==4)).sum()),classes={})
stats['habitats']={}
for i,name in enumerate(['plain','park','hill','shore']):
    pixels=wood&(habitat==i)
    n=cells(pixels&inside).sum(axis=2).ravel()
    best=int(n.argmax())
    stats['habitats'][name]=dict(pixels=int(pixels.sum()),groundPixels=int(n.sum()),site=where(best),patch=int(n[best]))
assert sum(v['pixels'] for v in stats['habitats'].values())==int(wood.sum())
for k,key in [(1,'wood'),(2,'crop'),(3,'grass')]:
    pixels=cover==k
    n=cells(pixels&inside).sum(axis=2).ravel()
    assert n.sum()>0
    ids=np.argsort(-n.astype('int32'),kind='stable')
    top=[]
    for i in ids:
        x,z=where(i)
        if not ground.contains(Point(x,z)) or any(np.hypot(x-t[0],z-t[1])<450 for t in top):continue
        top.append([x,z,int(n[i]),int(angles.flat[i]),int(relief.flat[i])])
        if len(top)==10:break
    stats['classes'][key]=dict(pixels=int(pixels.sum()),groundPixels=int(n.sum()),sites=top)
print(json.dumps(stats))
(out/'bake.json').write_text(json.dumps(stats,indent=2))
np.savez_compressed(source/'study.npz',cells=summary,wc=wc,hold=keep,candidates=candidates)
