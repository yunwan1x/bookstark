#!/usr/bin/env python3
"""Compile Luogang Park and its west approaches from OpenStreetMap 0.6 exports."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_feicui_map import extensions
from .build_nanyan_map import inside, length
from .build_qingyuan_map import clip_line
from .build_swan_map import (LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
                            centre, point_distance, project, ring_area, road_layer,
                            rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (4240, 9020, -1735, 2930)
PARK = '20671180'
GARDENS = '20671181'
LAWN = '20671183'
TERMINAL = '1256899859'
HANGAR = '983213816'
AIRPORT_GATE = '13452039011'
TERMINAL_ANNEX = '1464246697'
BEACON = '11103921340'
WATER = {'1464080065': '环翠湖', '1256899880': '海棠湾'}
TRAIL_TYPES = {'footway', 'cycleway', 'pedestrian', 'path', 'steps'}
ROAD_TAGS = SELECTED_ROAD_TAGS + ('bicycle', 'oneway:bicycle')


def play_area(x, z, margin=0):
    return 5980-margin < x < 8930+margin and -1590-margin < z < 2760+margin or (
        4240-margin < x < 6130+margin and -575-margin < z < 2870+margin)


def outer_rings(relation, map_ways, points):
    parts = [map_ways[m.get('ref')][0][:] for m in relation.findall('member[@type="way"]')
             if m.get('role') == 'outer']
    complete = []
    while parts:
        ring = parts.pop(0)
        while ring[-1] != ring[0]:
            for i, other in enumerate(parts):
                if other[0] == ring[-1] or other[-1] == ring[-1]:
                    tail = parts.pop(i)
                    if tail[-1] == ring[-1]:
                        tail.reverse()
                    ring.extend(tail[1:])
                    break
            else:
                raise ValueError(f'Open outline in OSM relation {relation.get("id")}')
        complete.append([points[ref] for ref in ring])
    return complete


def compile_map(tiles):
    base = json.loads((ROOT/'base/assets/district.json').read_text())
    nanyan = json.loads((ROOT/'src/assets/nanyan-map.json').read_text())
    existing = base['features'] + nanyan['features']
    ids = {str(feature[1]) for feature in existing}
    old_roads = defaultdict(list)
    for feature in existing:
        if feature[0] == 'road':
            ident = str(feature[1])
            match = re.fullmatch(r'nanyan-road-(\d+)-\d+', ident)
            old_roads[match[1] if match else ident].append(feature)
    map_nodes, map_ways = rows(tiles)
    points = {key: project(raw, base['origin']) for key, (raw, _) in map_nodes.items()}
    relations = {}
    for tile in tiles:
        relations.update({r.get('id'): r for r in ET.parse(tile).findall('relation')})
    for ident, sections in old_roads.items():
        if ident not in map_ways:
            continue
        old_nodes = [p for feature in sections for p in feature[5]]
        for ref in map_ways[ident][0]:
            point = points[ref]
            if not play_area(*point, 150):
                continue
            old_point = min(old_nodes, key=lambda p: point_distance(point, p))
            if point_distance(point, old_point) < 1.65:
                points[ref] = old_point

    def path(ident):
        return [points[ref] for ref in map_ways[ident][0]]

    park = outer_rings(relations[PARK], map_ways, points)
    gardens = outer_rings(relations[GARDENS], map_ways, points)
    lawn = outer_rings(relations[LAWN], map_ways, points)
    terminal, beacon = path(TERMINAL), points[BEACON]
    water = {name: path(ident) for ident, name in WATER.items()}
    features, details, levels, trails = [], {}, {}, {}
    for ident, (refs, tags) in map_ways.items():
        if ident in {TERMINAL, HANGAR, *WATER} or len(refs) < 2:
            continue
        line = [points[ref] for ref in refs]
        if not any(play_area(x, z, 155) for x, z in line):
            continue
        x, z = centre(line)
        highway, name = tags.get('highway'), tags.get('name', '')
        closed = len(refs) >= 4 and refs[0] == refs[-1]
        in_park = any(inside((x, z), ring) for ring in park)
        core = 6260 < x < 8570 and -1465 < z < 1305
        if highway and tags.get('area') != 'yes':
            layer = road_layer(tags)
            service = highway == 'service'
            is_trail = highway in TRAIL_TYPES or (service and in_park and core)
            if is_trail and core and layer == 0 and length(line) > (20 if service else 33):
                width = tags_number(tags.get('width')) or ROAD_WIDTHS.get(highway, 4.6)
                trails[ident] = [max(1.6, min(width, 8.0)), highway, line]
                continue
            if highway not in ROAD_TYPES or highway in TRAIL_TYPES or layer is None:
                continue
            if service and (not name and (tags.get('service') in ('parking_aisle','driveway') or length(line) < 110)):
                continue
            for i, leg in enumerate(piece for extension in extensions(line, old_roads.get(ident))
                                    if len(extension) > 1 for piece in clip_line(extension, BOUNDS)):
                if length(leg) < 5 or not any(play_area(*p, 100) for p in leg):
                    continue
                key = ident if ident not in old_roads and i == 0 else f'luogang-road-{ident}-{i}'
                road_tags = {k: tags[k] for k in ROAD_TAGS if k in tags}
                if 'width' not in road_tags:
                    lanes = tags_number(tags.get('lanes'))
                    road_tags['width'] = round(max(3.3, lanes*3.25+.7) if lanes
                                               else ROAD_WIDTHS.get(highway, 6.5), 1)
                features.append(['road', key, name, highway, layer, leg])
                details[key] = road_tags
        elif ident not in ids and closed and play_area(x, z, 75):
            area = ring_area(line)
            building = tags.get('building')
            if building and area >= (87 if in_park else 235) and math.dist((x, z), beacon) > 36:
                floors = tags_number(tags.get('building:levels'))
                hint = 3.8+min(28, area**.43*.65)
                if building in ('apartments','residential') and not in_park:
                    hint += 14
                height = tags_number(tags.get('height')) or (floors*3.13 if floors else hint)
                if ident == TERMINAL_ANNEX and not tags.get('height') and not floors:
                    height = 9.8
                features.append(['building', ident, name, building, round(height, 1), line])
                if floors:
                    levels[ident] = floors
            elif tags.get('landuse') in LAND_TYPES and area > 9800 and not in_park:
                features.append(['land', ident, name, tags['landuse'], 0, line])

    # The long promenade reuses the old runway axis. OpenStreetMap's service
    # line bends at its ends, away from the linear grass and concrete strips.
    east_walk = path('372448186')
    result = {'park': park, 'gardens': gardens, 'lawn': lawn, 'terminal': terminal,
              'beacon': beacon, 'hangar': path(HANGAR), 'airportGate': points[AIRPORT_GATE], 'water': water, 'runway': [east_walk[27], east_walk[15]],
              'trails': trails, 'features': features, 'roadDetails': details, 'buildingLevels': levels}
    output = ROOT/'src/assets/luogang-map.json'
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f'OpenStreetMap Luogang: {len(features)} map features, {len(trails)} paths, '
          f'{len(lawn)} grass outlines, {output.stat().st_size:,} source bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tiles', nargs='+', type=Path)
    compile_map(parser.parse_args().tiles)
