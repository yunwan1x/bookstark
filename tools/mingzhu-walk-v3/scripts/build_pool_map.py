#!/usr/bin/env python3
"""Project OpenStreetMap block boundaries along the 2002 bus corridor."""
import argparse
import json
from pathlib import Path

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_swan_map import project, rows

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {'shuyuan': '804642517', 'sun': '804832067', 'xifu': '804829757'}


def lot_boundaries(extract, origin):
    from build_botanic_map import park_rings

    nodes, ways = rows([extract/f'{name}.osm' for name in [*SOURCES, 'golden']])
    points = {ident: project(raw, origin) for ident, (raw, _) in nodes.items()}
    lots = {key: [points[ident] for ident in ways[osm][0]] for key, osm in SOURCES.items()}
    lots['golden'] = park_rings(extract/'golden.osm', '11108444', ways, points)[0]
    return lots


def street_signals(extract, origin):
    from build_dashu_map import junctions

    nodes, ways = rows(sorted(extract.glob('*.osm')))
    points = {ident: project(raw, origin) for ident, (raw, _) in nodes.items()}
    return junctions(ways, points, [('社岗路', '创业大道'), ('蜀鑫路', '创业大道')],
                     [(-2370, -1360, -9290, -8990)])


def fit_junctions(botanic):
    roads = {f[1]: f for f in botanic['features'] if f[0] == 'road'}
    # The eastbound Fanwa carriageway joins surface streets at both ends of the median.
    for key in ('196124725', 'botanic-road-196124725-1'):
        roads[key][4] = 0

    def connect(way, edge, points):
        """Insert the endpoints of short game links into the surveyed carriageway."""
        road = roads[way][5]
        i = road.index(edge[0])
        if road[i+1] != edge[1]:
            raise ValueError(f'Surveyed road {way} changed near {edge}')
        road[i+1:i+1] = points

    westbound = [-1575.7, -9456.7]
    connect('botanic-road-512442886-1', [[-1433.1, -9475.3], [-1818.9, -9424.9]], [westbound])
    north, south = [-1887.5, -9975.2], [-1884.8, -9957.9]
    connect('botanic-road-804833157-1', [[-1893.9, -10015.8], [-1883.3, -9948.4]], [north, south])
    links = [
        ('pool-median-link', '蜀鑫路口', 5.8, [[-1574.4, -9446.6], westbound]),
        ('pool-turnaround', '植物园接驳回车场', 5.4, [north, [-1889.1, -9983.4], [-1895.7, -9991.6],
         [-1904.9, -9993.0], [-1913.0, -9989.2], [-1917.0, -9980.0], [-1916.0, -9970.0],
         [-1910.5, -9963.2], [-1901.6, -9959.6], [-1892.6, -9957.7], south]),
    ]
    for key, name, width, path in links:
        botanic['features'].append(['road', key, name, 'service', 0, path])
        botanic['roadDetails'][key] = {'width': width, 'oneway': 'yes'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('extract', type=Path, help='Folder containing shuyuan, sun, xifu and golden OSM XML files')
    parser.add_argument('--streets', type=Path, required=True, help='OSM XML tiles covering Chuangye Avenue')
    args = parser.parse_args()
    origin = json.loads((ROOT/'base/assets/district.json').read_text())['origin']
    data = {'lots': lot_boundaries(args.extract, origin), 'signals': street_signals(args.streets, origin)}
    (ROOT/'src/assets/pool-map.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
