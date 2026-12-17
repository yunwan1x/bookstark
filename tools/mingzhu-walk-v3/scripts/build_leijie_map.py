#!/usr/bin/env python3
"""Project OpenStreetMap 0.6 exports of the Leijie–Wanghu corridor into the game.

Use adjacent map exports covering 117.275–117.303 E, 31.810–31.825 N.
The generated geography is © OpenStreetMap contributors, ODbL 1.0.
"""
import argparse
import json
import math
from pathlib import Path

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_feicui_map import extensions
from .build_nanyan_map import length
from .build_qingyuan_map import clip_line
from .build_south_map import legacy_roads
from .build_swan_map import (LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
                            centre, nearest_leg, point_distance, project, ring_area, road_layer,
                            rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (5180, 7492, -4780, -3300)
PARK = '217636134'
DISTRICTS = {'east': '422751293', 'west': '569127350', 'south': '1491796347'}
LANDMARKS = {'daguan': '1359413477', 'music': '1117808541', 'tea': '1359413478'}
WALKWAYS = {'802404846', '802404847', '802404848', '802404851', '802404852', '802404853'}


def inside(point, bounds=BOUNDS):
    x, z = point
    west, east, north, south = bounds
    return west <= x <= east and north <= z <= south


def in_ring(point, ring):
    x, z = point
    inside_ring = False
    for (ax, az), (bx, bz) in zip(ring, ring[1:]):
        if (az > z) != (bz > z) and x < ax+(bx-ax)*(z-az)/(bz-az):
            inside_ring = not inside_ring
    return inside_ring


def neighborhood_massing(features, previous):
    """Dress sparsely mapped residential blocks while preserving known footprints."""
    nearby = features+[row for row in previous if any(inside(p) for p in row[5])]
    streets = [row[5] for row in nearby if row[0] == 'road' and row[4] == 0]
    surveyed = [(centre(row[5]), row[5]) for row in nearby if row[0] == 'building']
    occupied = [(center, max(point_distance(center, p) for p in ring)) for center, ring in surveyed]
    for category, ident, _, kind, _, ring in features:
        if category != 'land' or kind != 'residential':
            continue
        area = ring_area(ring)
        if area < 6400:
            continue
        if sum(in_ring(center, ring) for center, _ in surveyed) >= 3:
            continue
        cx, cz = centre(ring)
        forward = max(((b[0]-a[0], b[1]-a[1]) for a, b in zip(ring, ring[1:])), key=lambda v: math.hypot(*v))
        yaw = math.atan2(forward[1], forward[0])
        if abs(math.sin(yaw)) > abs(math.cos(yaw)):
            yaw -= math.pi/2
        cos, sin = math.cos(yaw), math.sin(yaw)

        def at(u, v):
            return [round(cx+cos*u-sin*v, 1), round(cz+sin*u+cos*v, 1)]

        local_streets = [p for p in streets if nearest_leg((cx, cz), p)[0] < 260]
        candidates = [(u, v) for u in range(-174, 175, 58) for v in range(-156, 157, 52)]
        placed = 0
        for u, v in sorted(candidates, key=lambda p: math.hypot(*p)):
            center = at(u, v)
            w, d = 33+(placed%3)*4, 15+(int(ident)+placed)%5
            radius = math.hypot(w/2, d/2)
            outline = [at(u+a*w/2, v+b*d/2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            if not in_ring(center, ring) or any(not inside(p) or not in_ring(p, ring) for p in outline):
                continue
            if any(point_distance(center, p) < radius+r+5 for p, r in occupied):
                continue
            if any(nearest_leg(center, road)[0] < radius+7.5 for road in local_streets):
                continue
            floors = 5+(int(ident)//17+placed*3)%8
            key = f'leijie-infill-{ident}-{placed}'
            yield ['building', key, '', 'apartments', round(floors*3.1, 1), outline+[outline[0]]], floors
            occupied.append((center, radius))
            placed += 1
            if placed >= min(6, 1+area//6200):
                break


def compile_map(tiles):
    base = json.loads((ROOT/'base/assets/district.json').read_text())
    previous = base['features'][:]
    for name in ('swan-map', 'feicui-map', 'qingyuan-map', 'nanyan-map', 'luogang-map', 'hefei-south-map'):
        previous.extend(json.loads((ROOT/f'src/assets/{name}.json').read_text())['features'])
    roads = legacy_roads(previous)
    known = {str(row[1]) for row in previous}
    nodes, ways = rows(tiles)
    points = {key: project(ll, base['origin']) for key, (ll, _) in nodes.items()}
    for ident, sections in roads.items():
        if ident not in ways:
            continue
        old_points = [p for feature in sections for p in feature[5]]
        for ref in ways[ident][0]:
            point = points[ref]
            old = min(old_points, key=lambda p: point_distance(point, p))
            if point_distance(point, old) < 1.4:
                points[ref] = old

    def geometry(ident):
        return [points[ref] for ref in ways[ident][0]]

    reserved = {PARK, *DISTRICTS.values(), *LANDMARKS.values()}
    features, details, levels, walks = [], {}, {}, {}
    for ident, (refs, tags) in sorted(ways.items(), key=lambda row: int(row[0])):
        if ident in reserved or len(refs) < 2:
            continue
        path = geometry(ident)
        highway, name = tags.get('highway'), tags.get('name', '')
        if ident in WALKWAYS:
            walks[ident] = [4.4, path]
        elif highway in ROAD_TYPES and highway not in ('footway', 'path', 'steps', 'pedestrian', 'cycleway') and tags.get('area') != 'yes':
            layer = road_layer(tags)
            if layer is None or tags.get('access') == 'private':
                continue
            if highway == 'service' and not name and (tags.get('service') in ('parking_aisle', 'driveway') or length(path) < 24):
                continue
            lanes = tags_number(tags.get('lanes'))
            width = tags_number(tags.get('width')) or (lanes*3.25+.65 if lanes else ROAD_WIDTHS.get(highway.split('_')[0], 5.2))
            pieces = [leg for line in extensions(path, roads.get(ident)) if len(line) > 1
                      for leg in clip_line(line, BOUNDS) if length(leg) > 2.0]
            for index, leg in enumerate(pieces):
                key = f'leijie-road-{ident}-{index}' if ident in known or index else ident
                info = {key: tags[key] for key in (*SELECTED_ROAD_TAGS, 'bicycle') if key in tags}
                # These named service ways form the pedestrian market in the game.
                if ident in ('802404849', '802404850'):
                    highway, info['motor_vehicle'] = 'pedestrian', 'no'
                features.append(['road', key, name, highway, layer, leg])
                details[key] = {**info, 'width': round(width, 1)}
        if ident in known or len(refs) < 4 or refs[0] != refs[-1] or not inside(centre(path)):
            continue
        area = ring_area(path)
        building = tags.get('building')
        if building and building not in ('roof', 'shed') and area > 34:
            floors = tags_number(tags.get('building:levels'))
            hint = min(30, 4.1+area**.42*.56) + (9 if building in ('residential', 'apartments') else 0)
            height = tags_number(tags.get('height')) or (floors*3.15 if floors else hint)
            features.append(['building', ident, name, building, round(height, 1), path])
            if floors:
                levels[ident] = floors
        elif area > 1250 and (tags.get('landuse') in LAND_TYPES or tags.get('leisure') == 'park'):
            kind = 'recreation_ground' if tags.get('leisure') == 'park' else tags['landuse']
            features.append(['land', ident, name, kind, 0, path])

    for feature, floors in list(neighborhood_massing(features, previous)):
        features.append(feature)
        levels[feature[1]] = floors

    data = {
        'source': 'OpenStreetMap contributors · ways 422751293 / 1491796347 / 217636134',
        'bounds': BOUNDS,
        'park': geometry(PARK),
        'districts': {name: geometry(ident) for name, ident in DISTRICTS.items()},
        'landmarks': {name: geometry(ident) for name, ident in LANDMARKS.items()},
        'walks': walks,
        'features': features,
        'roadDetails': details,
        'buildingLevels': levels,
    }
    output = ROOT/'src/assets/leijie-map.json'
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f'Leijie: {len(features)} map features, {len(walks)} pedestrian ways, {output.stat().st_size:,} source bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tiles', nargs='+', type=Path)
    compile_map(parser.parse_args().tiles)
