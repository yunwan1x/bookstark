#!/usr/bin/env python3
"""Build the wildlife park's walkways from OpenStreetMap."""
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

from .build_swan_map import project, rows

ROOT = Path(__file__).resolve().parents[1]
OUTLINE = '909019198'
GATES = {'east': ('356901736', '13774126034'), 'south': ('356901737', '13774171178')}


def contains(point, ring):
    x, z = point
    return sum((b > z) != (d > z) and x < a + (c-a)*(z-b)/(d-b)
               for (a, b), (c, d) in zip(ring, ring[1:])) % 2 == 1


def walk_length(points):
    return sum(math.hypot(a-c, b-d) for (a, b), (c, d) in zip(points, points[1:]))


def compile_zoo(tiles):
    origin = json.loads((ROOT/'base/assets/district.json').read_text())['origin']
    nodes, ways = rows(tiles)
    projected = {key: project(raw, origin) for key, (raw, _) in nodes.items()}
    ring = [projected[node] for node in ways[OUTLINE][0]]
    walks, gates = {}, {}
    for key, (way, node) in GATES.items():
        path = ways[way][0]
        cut = path.index(node)
        outside, inside = path[:cut+1], path[cut:]
        if contains(projected[outside[0]], ring):
            outside, inside = list(reversed(inside)), list(reversed(outside))
        gates[key] = {'way': way,
                      'apron': [projected[n] for n in outside],
                      'gate': projected[node],
                      'toward': projected[inside[1]]}
    for way, (refs, tags) in ways.items():
        kind = tags.get('highway')
        if kind not in {'service', 'footway', 'path', 'steps'} or len(refs) < 2:
            continue
        points = [projected[n] for n in refs]
        if not any(contains(point, ring) for point in points) or walk_length(points) < 13:
            continue
        if tags.get('tunnel') not in (None, 'no'):
            continue
        walks[way] = [4.7 if kind == 'service' else 2.6 if kind == 'footway' else 1.85, points]
    return {'ring': ring, 'walks': walks, 'gates': gates}


def fit_zoo_roads(dashu, zoo):
    """Keep car approaches to the two gates and remove park walkways from motor routing."""
    approaches = {gate['way']: gate['apron'] for gate in zoo['gates'].values()}
    roads = []
    for row in dashu['features']:
        kind, ident = row[:2]
        if kind != 'road' or ident not in zoo['walks']:
            roads.append(row)
        elif ident in approaches:
            apron, path = approaches[ident], row[5]
            if apron[-1] in path and path[0] == apron[0]:
                row[5] = path[:path.index(apron[-1])+1]
            elif apron[-1] in path and path[-1] == apron[0]:
                row[5] = path[path.index(apron[-1]):]
            else:
                row[5] = apron
            roads.append(row)
        else:
            dashu['roadDetails'].pop(ident, None)
    dashu['features'] = roads


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tiles', type=Path, nargs='+', help='OSM map tile and full wildlife park outline')
    args = parser.parse_args()
    data = compile_zoo(args.tiles)
    out = ROOT/'src/assets/zoo-map.json'
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f"Wildlife park: {len(data['walks'])} walkways, {len(data['gates'])} entrances")
