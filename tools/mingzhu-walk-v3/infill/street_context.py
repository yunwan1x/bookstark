"""Bake compact street context on the registered satellite grid, without imagery."""
from pathlib import Path
from collections import Counter
import gzip, json, math, os, struct
import numpy as np
from rasterio import Affine
from rasterio.features import rasterize
from shapely.geometry import box, Point, Polygon, LineString, shape

root=Path(__file__).resolve().parents[1]
read=lambda p:json.loads(Path(p).read_text())

def landmarks(district):
    community=json.loads((root/'src/world/community-sites.js').read_text().split('=',1)[1].strip().rstrip(';').rstrip().removesuffix(']').rstrip().removesuffix(',')+']')
    for _,x,z,_,_,_,loop in community:
        yield (LineString([[x,z]]+loop).convex_hull if loop else Point(x,z)).buffer(32 if loop else 85)
    yield box(432,-309,820,-30)
    for name,fields in [('culture','ring'),('nanyan','boundary outer'),('feicui','park outer'),('swan','outer theatrePond'),
            ('dashu','park forest northStreet eastPark'),('oldTown','park bao'),('botanic','garden reservoir'),
            ('leijie','park'),('south','station park'),('luogang','hangar')]:
        for k in fields.split():yield Polygon(district[name+'Map'][k])
    for pts in [*district['luogangMap']['park'],*district['qingyuanMap']['boundary'],*district['southMap']['squares'].values(),
            *district['southMap']['ponds'],*district['leijieMap']['districts'].values(),district['dashuMap']['zoo']['ring']]:
        yield Polygon(pts)
    yield LineString(district['luogangMap']['runway']).buffer(95)

def bake():
    base=Path(os.environ.get('GIS_DIR','/tmp/mz3115/gis'))
    survey=Path(os.environ.get('COVER_DIR','/tmp/mz3115/cover'))
    stats=np.load(survey/'study.npz')['cells'].astype('int32')
    sig,n,m,west,north=struct.unpack('<4sHHdd',gzip.open(root/'infill/cover.bin').read(24))
    assert (sig,n,m)==(b'MZC2',3000,10) and stats.shape==(150,150,13)
    district=read(base/'district.json')
    holds=list(landmarks(district))
    sites=read(root/'base/assets/site-map.json')
    holds.extend(shape(site['geometry']).buffer(7) for site in sites)
    holds.extend(Point(x,z).buffer(12) for _,x,z in read(base/'base.json')['points']
                 if isinstance(x,(float,int)) and isinstance(z,(float,int)))
    # Protect every touched cell. The packed row intervals are tested again
    # for the ends of a fixture and the full pedestrian animation strip.
    grid=rasterize(holds,out_shape=(n,n),transform=Affine(m,0,west,0,m,north),
                   all_touched=True,dtype='uint8')
    ranges={}
    for z,row in enumerate(grid):
        if np.any(row):
            ranges[z]=np.flatnonzero(np.diff(np.pad(row,(1,1)))).tolist()
    blocks=read(root/'infill/blocks.json')
    def held(x,z):
        i=math.floor((x-west)/m);j=math.floor((z-north)/m)
        return not (0<=i<n and 0<=j<n) or bool(grid[j,i])
    # Optional, already registered local survey. Take only trusted categorical
    # hints for otherwise mixed cells, never ship names, addresses or tokens.
    hints=Counter()
    if source:=os.environ.get('CITY_SURVEY_JSON'):
        dataset=read(source)
        assert dataset['frame']=='hefei-game-metres' and dataset['redistribution']=='aggregate'
        for p in dataset['points']:
            x,z,zone=p['x'],p['z'],p['zone']
            if zone not in blocks['palette'] or held(x,z) or p.get('confidence',0)<.8:continue
            k=math.floor(x/blocks['tile'])*10000+math.floor(z/blocks['tile'])
            hints[k,zone]+=1
    voted={}
    for (k,zone),count in hints.most_common():
        if count>=2 and k not in voted:voted[k]=zone
    # Three bits each for developed fraction, vegetated fraction, surface
    # variation and open fields. High relief never becomes a measured road grade.
    def band(v):return np.clip(v*8//100,0,7)
    built=band(stats[:,:,3])
    green=band(np.where(stats[:,:,12]>=55,stats[:,:,5],np.sum(stats[:,:,:3],axis=2)))
    rough=np.minimum(7,stats[:,:,7]//5)
    field=band(stats[:,:,10])
    index=built+(green<<3)+(rough<<6)+(field<<9)
    assert held(614.5,-71.64)
    packed=dict(origin=[west,north],step=m,n=n,bands=n//20,profile=index.ravel().tolist(),holds=ranges,zones=voted)
    with open(root/'infill/street-context.json','w') as f:json.dump(packed,f,separators=(',',':'))
    report=dict(profile=index.size,mask=int(grid.sum()),sites=len(sites),supplementalZones=len(voted))
    print(report)
if __name__=='__main__':bake()
