"""Check the actual polygons baked for the renderer, including their dry holes."""
from pathlib import Path
from collections import Counter
import json
from shapely import LineString, Point, Polygon, union_all

root = Path(__file__).parent
data = json.loads((root / 'regional.json').read_text())
transport = json.loads((root / 'transport.json').read_text())
water = union_all([Polygon(points, holes).buffer(0) for _, _, points, holes in data['water']])
stations, docks, parks = [data[k] for k in ('stations','docks','parks')]
names = [s['key'] for s in stations + docks + parks]
assert len(names) == len(set(names))
assert len(data['riverMask']) == len(transport['rivers'])
for masked, (_, _, vertices) in zip(data['riverMask'],transport['rivers']):
    assert len(masked)==len(vertices)-1
    for bit,a,b in zip(masked,vertices,vertices[1:]):
        if bit=='1':
            assert water.covers(LineString([a[:2],b[:2]]))
assert len(data['trackTypes']) == len(transport['rail'])
assert set(data['trackTypes']) == set('efmp')
assert {'railWest', 'railHefei', 'portPaihe', 'portHefei', 'sunacLand'} <= set(names)
assert len(data['clearCover']) % 2 == 0
assert all(l < r for l, r in zip(data['clearCover'], data['clearCover'][1:]))
for site in stations:
    refs = site['path']
    assert len(refs) == len(set(map(abs, refs)))
    chain = []
    for ref in refs:
        assert 0 < abs(ref) <= len(transport['rail'])
        path = transport['rail'][abs(ref)-1][3][::1 if ref>0 else -1]
        if chain:
            assert chain[-1][:2] == path[0][:2], site['name']
            assert abs(chain[-1][2]-path[0][2]) <= 1.21
        chain.extend(path)
    route = LineString([p[:2] for p in chain])
    assert route.interpolate(site['d']).distance(Point(site['center'][:2])) < .25, site['name']
    assert route.length - max(site['d']+46,159) > 120
    assert site['platforms'] and min(p[2] for p in site['platforms']) > 0
for dock in docks:
    for mode in ('cruise', 'freight'):
        if mode not in dock:
            continue
        path = LineString(dock[mode])
        assert water.covers(path), (dock['name'], mode, path.difference(water).length)
        clearance = water.boundary.distance(path)
        assert clearance > (5 if 'river' in dock else 14), (dock['name'], mode, clearance)
        if not 'river' in dock:
            assert path.is_closed
        print(dock['name'], mode, round(path.length), 'm, bank', round(clearance, 2), 'm')
print('stations',Counter(s['kind'] for s in stations),'platforms',sum(len(s['platforms']) for s in stations))
print('tracks',Counter(data['trackTypes']))
print('docks',len(docks),'piers',len(data['piers']),'water',len(data['water']),'islands',len(data['islands']))
print('parks',Counter(s['kind'] for s in parks),'eligible',sum(bool(p['name']) and p['r']>11 for p in parks),
      'large',sum(bool(p['name']) and p['r']>26 for p in parks),'trees',sum(len(p['trees']) for p in parks))
