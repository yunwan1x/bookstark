#!/usr/bin/env python3
"""Import Hefei South's streets, railway and station outlines from OSM 0.6 XML."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import re

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_feicui_map import extensions
from .build_nanyan_map import length
from .build_qingyuan_map import clip_line
from .build_swan_map import (LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
                            centre, point_distance, project, ring_area, road_layer,
                            rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (1310, 7480, -3490, -1400)
STATION = '328506500'
SQUARES = {'north': '324758295', 'south': '373715187'}
PARK = '217636126'
PARKING = '1117808536'
RIVERS = ('597941769', '739026115', '922874519', '922874520')
PONDS = ('438754195', '438754197')
METRO = ('3637176227', '3637176235', '3637176242', '3637176248', '3637176411', '7284562662')
METRO_ENTRANCES = {
    '姚公庙': '9434711379', '南屏路': '9434711382', '薛河': '9434711385', '竹西': '9434711389',
}
DRAGON_BRIDGES = ('440487698', '440487699', '739026121', '739026122')
CUSTOM = {STATION, *SQUARES.values(), PARKING, *PONDS}


def within(point, margin=0):
    west, east, north, south = BOUNDS
    x, z = point
    return west-margin <= x <= east+margin and north-margin <= z <= south+margin


def legacy_roads(features):
    result = defaultdict(list)
    for feature in features:
        if feature[0] != 'road':
            continue
        ident = str(feature[1])
        source = re.fullmatch(r'(?:swan|feicui|qingyuan|nanyan|luogang|south)-road-(\d+)-\d+', ident)
        result[source[1] if source else ident].append(feature)
    return result


def compile_map(tiles):
    old = json.loads((ROOT/'base/assets/district.json').read_text())
    previous = old['features'][:]
    for area in ('swan', 'nanyan', 'luogang'):
        previous.extend(json.loads((ROOT/f'src/assets/{area}-map.json').read_text())['features'])
    used = {str(f[1]) for f in previous}
    roads = legacy_roads(previous)
    nodes, ways = rows(tiles)
    points = {key: project(raw, old['origin']) for key, (raw, _) in nodes.items()}
    for ident, sections in roads.items():
        if ident not in ways:
            continue
        old_points = [p for feature in sections for p in feature[5]]
        for ref in ways[ident][0]:
            point = points[ref]
            if not within(point, 200):
                continue
            closest = min(old_points, key=lambda p: point_distance(point, p))
            if point_distance(point, closest) < 1.55:
                points[ref] = closest

    def geometry(ident):
        return [points[ref] for ref in ways[ident][0]]

    features, detail, levels = [], {}, {}
    rail, park_paths = {}, {}
    for ident, (refs, tags) in ways.items():
        if ident in CUSTOM or len(refs) < 2:
            continue
        path = [points[ref] for ref in refs]
        if not any(within(p, 170) for p in path):
            continue
        x, z = centre(path)
        highway, name = tags.get('highway'), tags.get('name', '')
        closed = len(refs) >= 4 and refs[0] == refs[-1]
        station_ground = 5630 < x < 6230 and -2570 < z < -1640
        park_grid = 6250 < x < 7150 and -3500 < z < -2470
        if highway in ROAD_TYPES and tags.get('area') != 'yes':
            layer = road_layer(tags)
            if layer is None or tags.get('access') == 'private':
                continue
            width = tags_number(tags.get('width'))
            lanes = tags_number(tags.get('lanes'))
            width = width or (max(3.3, lanes*3.25+.65) if lanes else ROAD_WIDTHS.get(highway, 5.2))
            if highway in ('footway', 'path', 'pedestrian', 'cycleway', 'steps'):
                if layer == 0 and (station_ground or park_grid) and length(path) >= 7:
                    park_paths[ident] = [round(width, 1), path]
                elif highway == 'cycleway' and within((x, z)) and length(path) >= 12:
                    park_paths[ident] = [round(width, 1), path]
                continue
            if highway == 'service' and not name and (
                    tags.get('service') in ('parking_aisle', 'driveway') or length(path) < 29):
                continue
            for i, leg in enumerate(part for line in extensions(path, roads.get(ident)) if len(line) > 1
                                    for part in clip_line(line, BOUNDS)):
                if length(leg) < 2:
                    continue
                key = ident if ident not in used and i == 0 else f'south-road-{ident}-{i}'
                info = {k: tags[k] for k in (*SELECTED_ROAD_TAGS, 'bicycle') if k in tags}
                info['width'] = round(width, 1)
                # Their deck follows Longchuan Road's shallow grade above the river.
                if ident in DRAGON_BRIDGES:
                    layer = 0
                    info.pop('bridge', None)
                detail[key] = info
                features.append(['road', key, name, highway, layer, leg])
        if tags.get('railway') == 'rail' and (road_layer(tags) or 0) >= 0 and not tags.get('tunnel') and abs(x-6000) < 1800:
            for i, leg in enumerate(clip_line(path, (4850, 7250, -2510, -1800))):
                if length(leg) > 25:
                    rail[f'{ident}:{i}'] = leg
        if not closed or ident in used or not within((x, z), 80) or math.hypot(x, z) < 2840:
            continue
        area = ring_area(path)
        if tags.get('building') and tags.get('building') not in ('roof', 'shed') and area > 62:
            floors = tags_number(tags.get('building:levels'))
            hint = min(38, 4.4+area**.43*.61)
            if tags['building'] in ('residential', 'apartments') and not floors:
                hint += 10
            height = tags_number(tags.get('height')) or (floors*3.15 if floors else hint)
            features.append(['building', ident, name, tags['building'], round(height, 1), path])
            if floors:
                levels[ident] = floors
        elif (tags.get('landuse') in LAND_TYPES or tags.get('leisure') == 'park') and area > 1700:
            category = 'recreation_ground' if tags.get('leisure') == 'park' else tags['landuse']
            features.append(['land', ident, name, category, 0, path])

    result = {
        'source': f'OpenStreetMap contributors · way {STATION}',
        'bounds': BOUNDS,
        'station': geometry(STATION),
        'squares': {k: geometry(v) for k, v in SQUARES.items()},
        'park': geometry(PARK),
        'parking': geometry(PARKING),
        'stationTrack': [*geometry('295054400')[:-1], *geometry('295052986')],
        'rail': rail,
        'streams': [leg for ident in RIVERS for leg in clip_line(geometry(ident), BOUNDS) if length(leg) > 3],
        'ponds': [geometry(ident) for ident in PONDS],
        'walks': park_paths,
        'metro': {nodes[i][1]['name']: points[i] for i in METRO},
        'entrances': {name: [points[i], nodes[i][1].get('ref')] for name, i in METRO_ENTRANCES.items()},
        'features': features,
        'roadDetails': detail,
        'buildingLevels': levels,
    }
    output = ROOT/'src/assets/hefei-south-map.json'
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f'Hefei South: {len(features)} features, {len(rail)} rail sections, {len(park_paths)} public paths, '
          f'{output.stat().st_size:,} source bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tiles', nargs='+', type=Path)
    compile_map(parser.parse_args().tiles)
