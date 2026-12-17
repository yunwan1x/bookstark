#!/usr/bin/env python3
"""Project OSM trails and Copernicus GLO-30 elevation for the Dashu extension."""

import argparse
import base64
from collections import defaultdict
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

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
from .build_swan_map import (ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS, centre,
                            nearest_leg, point_distance, project, ring_area,
                            road_layer, rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
MOUNTAIN = (-7040, -3250, -8170, -5380)
APPROACH = (-3860, -1480, -6960, -2910)
# Disjoint OSM clipping windows with an unbroken seam at the connector.
WINDOWS = [MOUNTAIN, (-3250, -1480, -6960, -2910), (-3860, -3250, -5380, -2910)]
FOREST = '217633712'
PARK = '909019199'
NORTH_STREET = '807157981'
EAST_PARK = '1528058081'
TOWER = '266469921'
BROADCAST = '870616144'
WALKABLE = {'footway', 'path', 'pedestrian', 'steps', 'cycleway', 'track'}
FOREST_ROADS = {'266279084', '266279087', '266279089', '266279091', '266505015',
                '870616145', '910274471', '910274472', '1501683635', '1501683636', '1582401216'}
ROUTE = [
    ('266277296', '2718583994', '2718583996'),
    ('266279080', '2718583996', '2718599825'),
    ('910274471', '2718599825', '2718599840'),
    ('266279084', '2718599840', '13747773456'),
    ('1461778351', '13747773456', '2718599967'),
    ('266553827', '2718599967', '2718600036'),
]

def join_changjiang_carriageways(features):
    # The legacy district clips these three OSM ways at x=-6320. Their omitted
    # end nodes are inside the existing western map and meet the surveyed intersection.
    starts = {
        '347306486': [[-6357.7, -7993.1], [-6344.5, -7993.8]],
        '347306491': [[-6357.9, -7979.5], [-6346.2, -7979.3]],
    }
    for kind, ident, _name, _highway, _layer, path in features:
        if kind != 'road':
            continue
        if ident in starts and path[0][0] == -6320:
            path[:0] = starts[ident]
        if ident == '512320919' and path[-1][0] == -6320:
            path.extend([[-6343.5, -8009.8], [-6356.3, -8009.5]])


def inside_rect(point, rect, padding=0):
    x, z = point
    west, east, north, south = rect
    return west-padding <= x <= east+padding and north-padding <= z <= south+padding


def inside_ring(point, ring):
    x, z = point
    hit = False
    for (a, b), (c, d) in zip(ring, ring[1:]):
        if (b > z) != (d > z) and x < (c-a)*(z-b)/(d-b)+a:
            hit = not hit
    return hit


def line_parts(path):
    """Clip against the union while retaining shared junction coordinates."""
    pieces = []
    for rect in WINDOWS:
        for part in clip_line(path, rect):
            if length(part) > 1 and part not in pieces:
                pieces.append(part)
    return pieces


def thin(line, spacing):
    """Subdivide long segments so road surfaces can follow the elevation."""
    result = [line[0]]
    for a, b in zip(line, line[1:]):
        segments = math.ceil(point_distance(a, b)/spacing)
        for i in range(1, segments+1):
            t = i/segments
            result.append([round((1-t)*x+t*y, 1) for x, y in zip(a, b)])
    return result


def junctions(ways, points, pairs=None, windows=WINDOWS):
    """Place simulated stop lines on incoming OSM carriageways."""
    if pairs is None:
        pairs = [('科学大道', '红枫路'), ('香樟大道', '望江西路'),
                 ('玉兰大道', '黄山路'), ('玉兰大道', '望江西路'), ('枫林路', '望江西路')]
    named = defaultdict(list)
    for refs, tags in ways.values():
        if tags.get('highway') in ROAD_TYPES - WALKABLE and road_layer(tags) == 0:
            named[tags.get('name')].append((refs, tags))

    result = []
    for names in pairs:
        common = set(r for feature, _ in named[names[0]] for r in feature)
        common &= set(r for feature, _ in named[names[1]] for r in feature)
        common = {r for r in common if any(inside_rect(points[r], rect, -28) for rect in windows)}
        if not common:
            continue
        centre_x, centre_z = centre([points[r] for r in sorted(common)])
        stop_lines = []
        for axis, name in enumerate(names):
            for refs, tags in named[name]:
                direction = tags.get('oneway')
                for i, ref in enumerate(refs):
                    if ref not in common:
                        continue
                    for step in (-1, 1):
                        if step > 0 and direction == 'yes' or step < 0 and direction == '-1':
                            continue
                        run = i + step
                        while 0 <= run < len(refs) and point_distance((centre_x, centre_z), points[refs[run]]) < 22:
                            run += step
                        if not 0 <= run < len(refs):
                            continue
                        x0, z0 = points[refs[run-step]]
                        x1, z1 = points[refs[run]]
                        dx, dz = x1-x0, z1-z0
                        gap = math.hypot(dx, dz)
                        if gap < .1:
                            continue
                        # Stop several metres back from the mapped crossing island.
                        reach = min(gap, max(2.4, 27-point_distance((x0, z0), (centre_x, centre_z))))
                        x, z = x0+dx/gap*reach, z0+dz/gap*reach
                        yaw = math.atan2(dx, dz)
                        width = tags_number(tags.get('width'))
                        lanes = tags_number(tags.get('lanes'))
                        width = width or (lanes*3.25+.65 if lanes else ROAD_WIDTHS.get(tags['highway'], 8.5))
                        inbound = width if direction in ('yes', '-1') else width/2
                        if any(a[6] == axis and math.cos(a[2]-yaw) > .86 and math.hypot(a[0]-x,a[1]-z) < 35 for a in stop_lines):
                            continue
                        stop_lines.append([round(x, 1), round(z, 1), round(yaw, 4),
                                           round(width, 1), round(inbound, 1), round(inbound/2+1.1, 1),
                                           axis, name, 3])
        if len(stop_lines) >= 3 and len({a[6] for a in stop_lines}) == 2:
            result.append(stop_lines)
    return result


def elevation_sampler(path, origin):
    raster = Image.open(path)
    scale = float(raster.tag_v2[33550][0])
    _, _, _, lon0, lat0, _ = raster.tag_v2[33922]
    # Use this tile's tie point and spacing to align the terrain with OSM.
    crop_x, crop_y = 490, 480
    grid = np.asarray(raster.crop((crop_x, crop_y, 790, 800)), dtype=np.float32)
    grid = gaussian_filter(grid, .47)
    inverse = np.linalg.inv([[94654.8, -223.26], [-192.31, -110838.85]])

    def sample(x, z):
        lon = inverse[0, 0]*x + inverse[0, 1]*z + origin[0]
        lat = inverse[1, 0]*x + inverse[1, 1]*z + origin[1]
        px, py = (lon-lon0)/scale-.5-crop_x, (lat0-lat)/scale-.5-crop_y
        if min(np.min(px), np.min(py)) < 0 or np.max(px) >= grid.shape[1]-1 or np.max(py) >= grid.shape[0]-1:
            raise ValueError('Elevation sample outside the GeoTIFF window')
        return map_coordinates(grid, [np.atleast_1d(py), np.atleast_1d(px)], order=1)
    return sample


def encode_elevation(sample):
    step = 32
    x0, z0, width, depth = -7200, -8320, 182, 175
    x, z = np.meshgrid(x0+np.arange(width)*step, z0+np.arange(depth)*step)
    levels = np.maximum(.2, sample(x, z)-40.5)
    mask = ((x < -3100) & (z < -5170)) | ((x > -4070) & (z > -7140))
    quantized = np.rint(np.where(mask, levels, 0)*5).astype(np.int16)
    # Row prediction compresses long stretches of subtly varying heights.
    deltas = np.diff(quantized, axis=1, prepend=np.zeros((depth, 1), dtype=np.int16))
    return [x0, z0, step, width, depth, base64.b64encode(deltas.astype('<i2').tobytes()).decode('ascii')]


def compile_map(tiles, elevation):
    old = json.loads((ROOT/'base/assets/district.json').read_text())
    previous = old['features'][:]
    for area in ('swan', 'feicui', 'qingyuan', 'nanyan', 'luogang', 'hefei-south', 'leijie'):
        previous.extend(json.loads((ROOT/f'src/assets/{area}-map.json').read_text())['features'])
    used = {str(row[1]) for row in previous}
    earlier = legacy_roads(previous)

    nodes, ways = rows(tiles)
    points = {ident: project(raw, old['origin']) for ident, (raw, _) in nodes.items()}
    for ident in ways.keys() & earlier.keys():
        reference = [p for road in earlier[ident] for p in road[5]]
        for ref in ways[ident][0]:
            point = points[ref]
            if any(inside_rect(point, rect, 160) for rect in WINDOWS):
                nearest = min(reference, key=lambda p: point_distance(point, p))
                if point_distance(point, nearest) < 1.55:
                    points[ref] = nearest

    def geometry(ident):
        return [points[ref] for ref in ways[ident][0]]

    forest, park, north_street, east_park = map(geometry, (FOREST, PARK, NORTH_STREET, EAST_PARK))
    sample = elevation_sampler(elevation, old['origin'])
    features, details, levels = [], {}, {}
    trails, ponds, blocks, grounds = {}, {}, [], []
    town_roads = []
    street_nodes = {ref for refs, tags in ways.values()
                    if tags.get('highway') in ROAD_TYPES - WALKABLE - {'service'} for ref in refs}
    custom = {FOREST, PARK, NORTH_STREET, EAST_PARK, TOWER, BROADCAST}
    for ident, (refs, tags) in ways.items():
        if ident in custom or len(refs) < 2:
            continue
        path = [points[ref] for ref in refs]
        highway, name = tags.get('highway'), tags.get('name', '')
        parts = line_parts(path)
        if not parts:
            continue
        x, z = centre(path)
        local = any(inside_rect((x, z), rect) for rect in WINDOWS)
        around_park = inside_ring((x, z), park) or inside_ring((x, z), east_park)
        old_city = x >= -1860 and -4725 < z < -2500
        in_forest = inside_ring((x, z), forest)
        if highway in ROAD_TYPES | WALKABLE and tags.get('area') != 'yes':
            layer = road_layer(tags)
            if layer is None or tags.get('access') == 'private' and ident not in FOREST_ROADS:
                continue
            if highway in WALKABLE or ident in FOREST_ROADS or highway == 'service' and in_forest:
                if layer == 0 and (around_park or in_forest or abs(x+4140)<285 and abs(z+7770)<270):
                    for i, part in enumerate(parts):
                        if length(part) > 4:
                            width = min(7, tags_number(tags.get('width')) or ROAD_WIDTHS.get(highway, 3))
                            trails[f'{ident}:{i}'] = [name, 'path' if highway == 'track' else highway, width, part]
                continue
            if highway == 'service' and not name and (
                    tags.get('service') in ('parking_aisle', 'driveway') or
                    (sum(ref in street_nodes for ref in refs) < 2 and length(path) < 103)):
                continue
            if old_city and ident not in earlier and not any(x < -1870 for x, z in path):
                continue
            lanes = tags_number(tags.get('lanes'))
            width = tags_number(tags.get('width')) or (max(3.3, lanes*3.25+.65) if lanes else ROAD_WIDTHS.get(highway, 5.2))
            for i, part in enumerate(part for patch in extensions(path, earlier.get(ident))
                                     for part in line_parts(patch) if length(part) > 5):
                key = ident if ident not in used and i == 0 else f'dashu-road-{ident}-{i}'
                if layer == 0 and max(map(point_distance, part, part[1:]), default=0) > 42:
                    part = thin(part, 36)
                features.append(['road', key, name, highway, layer, part])
                details[key] = {k: tags[k] for k in SELECTED_ROAD_TAGS if k in tags}
                details[key]['width'] = round(width, 1)
                if layer == 0 and (name or highway in ('trunk', 'primary', 'secondary')):
                    town_roads.append((part, width))
        if not local or old_city or refs[0] != refs[-1] or len(path) < 4 or ident in used:
            continue
        area = ring_area(path)
        if tags.get('natural') == 'water' and area > 1800:
            footprint = [p for p in path[:-1]]
            heights = sample(*np.array(footprint).T)
            ponds[ident] = [round(float(np.percentile(heights, 40))-40.56, 2), path]
        if tags.get('building') and tags['building'] not in ('shed', 'roof', 'service', 'no') and area > 146 and not(in_forest or inside_ring((x, z), north_street)):
            blocks.append((area, ident, tags, path, x, z))
        if (tags.get('leisure') == 'park' or tags.get('landuse') == 'grass') and 3000 < area < 150000:
            grounds.append(path)

    # Keep the buildings that frame the roads at street level and preserve
    # the shape of the skyline without filling the archive with distant sheds.
    blocks.sort(reverse=True, key=lambda b: b[0])
    cells = defaultdict(int)
    for area, ident, tags, path, x, z in blocks:
        cell = (math.floor(x/200), math.floor(z/200))
        if cells[cell] >= 3 or not any(nearest_leg((x, z), line)[0] < 160 for line, _ in town_roads
                                      if any(abs(px-x)<280 and abs(pz-z)<280 for px, pz in line)):
            continue
        cells[cell] += 1
        floors = tags_number(tags.get('building:levels'))
        height = tags_number(tags.get('height')) or (floors*3.15 if floors else min(33, 4+area**.48*.48))
        features.append(['building', ident, tags.get('name', ''), tags['building'], round(height, 1), path])
        if floors:
            levels[ident] = floors

    # Resolve from the OSM graph, so recorded turns can't drift away from
    # the trail if the source ways get minor alignment edits.
    east_hike = []
    for ident, start, end in ROUTE:
        refs = ways[ident][0]
        a, b = refs.index(start), refs.index(end)
        run = refs[a:b+1] if a <= b else refs[b:a+1][::-1]
        if east_hike and east_hike[-1] != points[run[0]]:
            raise ValueError('Disconnected OSM hiking route')
        east_hike.extend(points[r] for r in (run[1:] if east_hike else run))

    data = {
        'source': 'OpenStreetMap contributors · Copernicus GLO-30',
        'forest': forest, 'park': park, 'northStreet': north_street, 'eastPark': east_park,
        'tower': [*[round(v, 1) for v in centre(geometry(TOWER)[:-1])], tags_number(ways[TOWER][1].get('height'))],
        'broadcast': geometry(BROADCAST),
        'peak': [*points['2720857095'], int(nodes['2720857095'][1]['ele'])],
        'overlooks': [points[i] for i in ('14121828484', '14121828485')],
        'trails': trails, 'hike': east_hike, 'ponds': ponds, 'grounds': grounds, 'junctions': junctions(ways, points),
        'heights': encode_elevation(sample),
        'features': features, 'roadDetails': details, 'buildingLevels': levels,
    }
    output = ROOT/'src/assets/dashu-map.json'
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f'Dashu: {len(details)} road sections, {sum(cells.values())} buildings, '
          f'{len(trails)} trail sections, {len(ponds)} ponds, {length(east_hike):.0f} m hiking route, '
          f'{output.stat().st_size:,} source bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--elevation', type=Path, required=True)
    parser.add_argument('tiles', nargs='+', type=Path)
    args = parser.parse_args()
    compile_map(args.tiles, args.elevation)
