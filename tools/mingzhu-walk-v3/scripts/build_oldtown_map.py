#!/usr/bin/env python3
"""Project the Ningguo Road to Xiaoyaojin corridor from OpenStreetMap and GLO-30."""
import argparse
import base64
import json
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_dashu_map import junctions
from .build_feicui_map import extensions
from .build_swan_map import (LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
                            project, point_distance, road_layer, rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
WINDOWS = ((5500, 7610, -8480, -4690), (5450, 7580, -10485, -8375))
CORE = (5495, 7380, -10390, -9040)
WALK_STREETS = ('89922674', '275453888', '303050370', '303050371', '422766295')
PARK, BAO_PARK = '891238888', '216958257'
LANDMARKS = {'mingjiao': '283102450', 'li': '885712635', 'pavilion': '466001487'}
STATIONS = (
    ('wanghu', '8506489916', ()),
    ('gedadian', '2987302597', (('A', '8481937359'), ('B', '8481937358'))),
    ('qiupu', '2987302599', (('A', '8481937357'), ('D', '8481937354'))),
    ('zhugang', '13418355207', (('A', '8481937353'), ('D', '8481937350'))),
    ('hegongda', '2987302601', (('A', '8481937349'), ('D', '8481937348'))),
    ('baogong', '2987302603', (('A', '8481937346'), ('D', '8481937345'))),
    ('dadongmen', '5371044758', (('A', '8480149162'), ('B', '8480149161'), ('E', '8480149160'))),
)
SIGNALS = (
    ('宁国路', '南一环路'), ('宁国南路', '望江东路'), ('宁国路', '芜湖路'),
    ('马鞍山路', '芜湖路'), ('马鞍山路', '太湖路'), ('马鞍山路', '望江东路'),
    ('环城东路', '长江中路'), ('胜利路', '长江东路'), ('宿州路', '长江中路'),
    ('宿州路', '寿春路'), ('逍遥津路', '寿春路'), ('环城东路', '寿春路'),
)
PUBLIC = ROAD_TYPES - {'footway', 'path', 'steps', 'cycleway', 'pedestrian'}


def rectangle(rect):
    x, X, z, Z = rect
    return box(x, z, X, Z)


def pieces(geometry, kind):
    if geometry.geom_type == kind and not geometry.is_empty:
        yield geometry
    elif hasattr(geometry, 'geoms'):
        for part in geometry.geoms:
            yield from pieces(part, kind)


def coords(line):
    result = []
    for x, z in line.coords:
        p = [round(x, 1), round(z, 1)]
        if not result or result[-1] != p:
            result.append(p)
    return result


def clipped_lines(points, area):
    path = LineString(points)
    for route in pieces(path.intersection(area), 'LineString'):
        if route.length < 2.5:
            continue
        run = coords(route)
        if path.project(Point(run[-1])) < path.project(Point(run[0])):
            run.reverse()
        yield run


def elevations(path, origin):
    raster = Image.open(path)
    scale = float(raster.tag_v2[33550][0])
    _, _, _, lon0, lat0, _ = raster.tag_v2[33922]
    left, top = 990, 440
    cells = gaussian_filter(np.asarray(raster.crop((left, top, 1140, 680)), dtype=np.float32), 1.04)
    inverse = np.linalg.inv([[94654.8, -223.26], [-192.31, -110838.85]])

    def sample(x, z):
        lon = inverse[0, 0]*x + inverse[0, 1]*z + origin[0]
        lat = inverse[1, 0]*x + inverse[1, 1]*z + origin[1]
        values = map_coordinates(cells, [np.atleast_1d((lat0-lat)/scale-.5-top),
                                         np.atleast_1d((lon-lon0)/scale-.5-left)], order=1)
        return (values-24.0)*.59
    return sample


def encode_height(sample):
    x, z, step, width, depth = 5400, -10536, 32, 73, 186
    xx, zz = np.meshgrid(x+np.arange(width)*step, z+np.arange(depth)*step)
    height = np.rint(sample(xx, zz)*5).astype(np.int16)
    delta = np.diff(height, axis=1, prepend=np.zeros((depth, 1), dtype=np.int16))
    return [x, z, step, width, depth, base64.b64encode(delta.astype('<i2').tobytes()).decode()]


def shop_fronts(buildings, lanes):
    paths=[LineString(lanes[key]) for key in WALK_STREETS]
    blocks=[Polygon(row[5]).buffer(0) for row in buildings]
    candidates=[]
    for row, block in zip(buildings, blocks):
        if block.is_empty or min(path.distance(block) for path in paths)>29:
            continue
        for a,b in zip(row[5], row[5][1:]):
            dx,dz=b[0]-a[0],b[1]-a[1]
            length=math.hypot(dx,dz)
            if length<5.8:
                continue
            nx,nz=dz/length,-dx/length
            if block.covers(Point((a[0]+b[0])/2+.55*nx,(a[1]+b[1])/2+.55*nz)):
                nx,nz=-nx,-nz
            bays=max(1,min(10,math.floor(length/7.2)))
            for i in range(bays):
                f=(i+.5)/bays
                x,z=a[0]+f*dx,a[1]+f*dz
                front=Point(x+2.10*nx,z+2.10*nz)
                edge=Point(x,z)
                gap,index=min((path.distance(edge),i) for i,path in enumerate(paths))
                path=paths[index]
                if gap>29 or gap<(6.6 if index==0 else 2.0) or path.distance(front)>=gap-.75:
                    continue
                if any(poly.covers(front) for poly in blocks):
                    continue
                candidates.append((index,round(path.project(edge),1),abs(gap-(11 if index==0 else 4)),
                                   [round(x+.08*nx,2),round(z+.08*nz,2),round(math.atan2(nx,nz),4),round(min(length/bays-.65,7.55),2)]))
    count={}
    result=[]
    for index,run,score,bay in sorted(candidates,key=lambda r:(r[0],math.floor(r[1]/40),r[2])):
        sector=(index,math.floor(run/40))
        if count.get(sector,0)>=(2 if index==0 else 1):
            continue
        if any(math.hypot(bay[0]-p[0],bay[1]-p[1])<7.1 for p in result):
            continue
        result.append(bay)
        count[sector]=count.get(sector,0)+1
    return result


def compile_oldtown(tiles, river, heightmap):
    base = json.loads((ROOT/'base/assets/district.json').read_text())
    previous = base['features'][:]
    for district in ('hefei-south', 'leijie', 'luogang'):
        previous.extend(json.loads((ROOT/f'src/assets/{district}-map.json').read_text())['features'])
    known = {str(r[1]) for r in previous}
    old_roads = {}
    for record in previous:
        if record[0] != 'road':
            continue
        source = re.fullmatch(r'(?:south|leijie|luogang)-road-(\d+)-\d+', str(record[1]))
        old_roads.setdefault(source[1] if source else str(record[1]), []).append(record)
    nodes, ways = rows([*tiles, river])
    projected = {key: project(ll, base['origin']) for key, (ll, _) in nodes.items()}
    region = unary_union([rectangle(w) for w in WINDOWS])
    core = rectangle(CORE)
    # Snap surveyed vertices to existing road endpoints at the Leijie seam.
    for way in old_roads.keys() & ways.keys():
        old = [p for row in old_roads[way] for p in row[5]]
        for ref in ways[way][0]:
            p = projected[ref]
            if p[1] < -5390 or p[1] > -4450:
                continue
            nearest = min(old, key=lambda q: point_distance(p, q))
            if point_distance(p, nearest) < 1.6:
                projected[ref] = nearest

    def geometry(key):
        return [projected[ref] for ref in ways[key][0]]

    park, bao = geometry(PARK), geometry(BAO_PARK)
    park_area = Polygon(park)
    landmark = {k: geometry(way) for k, way in LANDMARKS.items()}
    landmarks = unary_union([Polygon(r).buffer(1.6) for r in landmark.values()])
    roads, land, details, levels, lanes, trails = [], [], {}, {}, {}, []
    bridge_ids,park_bridges = [],[]
    for way, (refs, tags) in sorted(ways.items(), key=lambda row: int(row[0])):
        if len(refs) < 2:
            continue
        path = geometry(way)
        name, highway = tags.get('name', ''), tags.get('highway')
        if way in WALK_STREETS:
            lanes[way] = path
        if highway in ('footway', 'path', 'pedestrian', 'steps') and len(path) > 1:
            if road_layer(tags) == 0 and (core.covers(Point(path[0])) or park_area.covers(Point(path[0]))):
                length = LineString(path).length
                if length > 8.6:
                    trails.append([22 if way == WALK_STREETS[0] else (4.3 if highway == 'pedestrian' else 2.4), path])
        motor = highway in PUBLIC and (highway != 'service' or name or (
            tags.get('service') not in ('driveway', 'parking_aisle') and LineString(path).length > 36))
        bridge = tags.get('bridge') == 'yes' and highway in ('footway', 'pedestrian')
        if bridge and park_area.covers(LineString(path).interpolate(.5,normalized=True)):
            width=tags_number(tags.get('width')) or 3.0
            park_bridges.append([name or '逍遥津步行桥',width,path])
            continue
        if (motor or bridge) and tags.get('area') != 'yes' and tags.get('access') != 'private':
            layer = road_layer(tags)
            if layer is not None and 0 <= layer <= 1:
                lanes_count = tags_number(tags.get('lanes'))
                width = tags_number(tags.get('width')) or (lanes_count*3.26+.65 if lanes_count else ROAD_WIDTHS.get(highway, 8.5))
                new = [p for line in extensions(path, old_roads.get(way)) if len(line)>1
                       for p in clipped_lines(line, region)]
                for i, route in enumerate(new):
                    key = f'oldtown-road-{way}-{i}' if way in known or i else way
                    info = {k: tags[k] for k in SELECTED_ROAD_TAGS if k in tags}
                    details[key] = {**info, 'width': round(width, 1)}
                    # The bridge uses its own continuous deck in the 3D scene.
                    roads.append(['road', key, name, highway, 0 if way=='273399752' else layer, route])
                    if layer == 1 and highway not in ('motorway', 'trunk'):
                        bridge_ids.append(key)
        if way in known or len(refs)<4 or refs[0]!=refs[-1]:
            continue
        building, landuse = tags.get('building'), tags.get('landuse')
        if not building and landuse not in LAND_TYPES:
            continue
        poly = Polygon(path)
        central = poly.centroid
        if not region.covers(central) or way in (PARK, BAO_PARK) or landmarks.covers(central):
            continue
        if building and building not in ('roof', 'shed'):
            if poly.area < (42 if core.covers(central) else 125):
                continue
            ring = coords(poly.simplify(.48 if core.covers(central) else .95, preserve_topology=True).exterior)
            if len(ring) < 4:
                continue
            floors = tags_number(tags.get('building:levels'))
            hint = 5.6+min(24, poly.area**.40*.60)+(5.2 if building in ('residential', 'apartments') else 0)
            h = tags_number(tags.get('height')) or (floors*3.14 if floors else hint)
            land.append(['building', way, name, building, round(h,1), ring])
            if floors:
                levels[way] = floors
        elif poly.area > 2600 and landuse in LAND_TYPES:
            land.append(['land', way, name, landuse, 0, coords(poly.simplify(1.3).exterior)])

    sample = elevations(heightmap, base['origin'])
    water = []
    def add_water(body, name, mode):
        for polygon in pieces(body.intersection(region).simplify(.68, preserve_topology=True), 'Polygon'):
            if polygon.area < 395:
                continue
            exterior = coords(polygon.exterior)
            x, z = np.array(exterior).T
            level = round(float(np.quantile(sample(x, z), .23))-.24, 2)
            water.append([name, mode, level, exterior, [coords(r) for r in polygon.interiors]])

    river_relation = ET.parse(river).find("relation[@id='7604052']")
    lines = [LineString(geometry(m.get('ref'))) for m in river_relation.findall("member[@role='outer']")]
    add_water(unary_union(list(polygonize(lines))), '南淝河', 'river')
    lake = Polygon(geometry('466001436'), [geometry('482133337'), geometry('482133336')])
    add_water(lake, '逍遥湖', 'lake')
    for way, (refs, tags) in ways.items():
        if len(refs)<4 or refs[0]!=refs[-1] or tags.get('natural')!='water':
            continue
        pool=Polygon(geometry(way)).buffer(0)
        if pool.area>395 and park_area.covers(pool.centroid) and pool.intersection(lake).area<pool.area*.2:
            add_water(pool, '逍遥津园内水面', 'lake')
    for way in ('465992225', '465993806'):
        add_water(Polygon(geometry(way)).buffer(0), '包河', 'lake')
    data = {
        'source': 'OpenStreetMap contributors · Copernicus GLO-30',
        'features': roads+land, 'roadDetails': details, 'buildingLevels': levels,
        'park': park, 'bao': bao, 'landmarks': landmark, 'water': water,
        'lanes': lanes, 'walks': trails, 'bridgeIds': bridge_ids, 'height': encode_height(sample),
        'riverCrossing': geometry('273399752'), 'parkBridges': park_bridges,
        'shops': shop_fronts([row for row in land if row[0]=='building'],lanes),
        'junctions': junctions(ways, projected, SIGNALS, WINDOWS),
        'stations': {key: [projected[centre], [[label, *projected[node]] for label, node in exits]]
                     for key, centre, exits in STATIONS},
    }
    return data


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tiles', nargs='+', type=Path)
    parser.add_argument('--river', required=True, type=Path)
    parser.add_argument('--elevation', required=True, type=Path)
    args = parser.parse_args()
    data = compile_oldtown(args.tiles, args.river, args.elevation)
    out = ROOT/'src/assets/old-town-map.json'
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f"Old town: {len(data['features'])} features, {len(data['walks'])} walks, {len(data['junctions'])} intersections")
