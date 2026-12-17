#!/usr/bin/env python3
"""Compile the western metro corridor and Dongpu shore from OSM and GLO-30."""
import argparse
import base64
from collections import defaultdict
from math import ceil, floor, hypot
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_dashu_map import inside_rect, inside_ring, junctions
from .build_feicui_map import extensions
from .build_nanyan_map import length
from .build_qingyuan_map import boundaries, clip_line
from .build_swan_map import (ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS, centre,
                            nearest_leg, point_distance, project, ring_area, road_layer,
                            rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
WINDOWS = [(-6320, 90, -9150, -7835), (-5390, -1180, -11440, -9150),
           (-3270, -1300, -7835, -6660)]
GARDEN = '20682569'
RESERVOIR = '2048090'
GATE_IDS = {'south': '1083024630', 'east': '1083024672'}
ENTRANCES = {
    'west': ('3634890897', ['8481935784', '8481935785', '8481935786']),
    'dashu': ('3634890896', ['8481935789', '8481935790', '8481935787', '8481935788']),
    'tianzhu': ('3634890895', ['8481935793', '8481935794', '8481935792', '8481935791']),
    'science': ('3634890771', ['8481935795', '8481935797', '8481935796']),
    'shilimiao': ('3634890893', ['8481935800', '8481935798', '8481935799']),
}
PARK_WAYS = {'footway', 'pedestrian', 'path', 'steps', 'cycleway'}
JUNCTIONS = [('科学岛路', '樊洼路'), ('香樟大道', '长江西路'), ('天柱路', '长江西路'),
             ('科学大道', '长江西路'), ('社岗路', '樊洼路'), ('植物园南路', '社岗路')]


def simplify(path, tolerance):
    if len(path) <= 2:
        return path
    a, b = path[0], path[-1]
    dx, dz = b[0]-a[0], b[1]-a[1]
    inverse = 1/(dx*dx+dz*dz or 1)
    best, cut = tolerance*tolerance, None
    for i, (x, z) in enumerate(path[1:-1], 1):
        f = max(0, min(1, ((x-a[0])*dx+(z-a[1])*dz)*inverse))
        d = (x-a[0]-f*dx)**2+(z-a[1]-f*dz)**2
        if d > best:
            best, cut = d, i
    if cut is None:
        return [a, b]
    return simplify(path[:cut+1], tolerance)[:-1]+simplify(path[cut:], tolerance)


def area_features():
    base = json.loads((ROOT/'base/assets/district.json').read_text())
    features = base['features'][:]
    for area in ('swan', 'feicui', 'qingyuan', 'nanyan', 'luogang', 'hefei-south', 'leijie', 'dashu'):
        features.extend(json.loads((ROOT/f'src/assets/{area}-map.json').read_text())['features'])
    roads = defaultdict(list)
    for f in features:
        if f[0] == 'road':
            key = str(f[1])
            extra = re.fullmatch(r'[a-z]+-road-(\d+)-\d+', key)
            roads[extra[1] if extra else key].append(f)
    return base['origin'], {str(f[1]) for f in features}, roads


def elevation_sampler(path, origin):
    raster = Image.open(path)
    scale = float(raster.tag_v2[33550][0])
    _, _, _, lon0, lat0, _ = raster.tag_v2[33922]
    crop_x, crop_y = 485, 385
    grid = np.asarray(raster.crop((crop_x, crop_y, 827, 586)), dtype=np.float32)
    grid = gaussian_filter(grid, .50)
    inverse = np.linalg.inv([[94654.8, -223.26], [-192.31, -110838.85]])

    def sample(x, z):
        lon = inverse[0, 0]*x + inverse[0, 1]*z + origin[0]
        lat = inverse[1, 0]*x + inverse[1, 1]*z + origin[1]
        px, py = (lon-lon0)/scale-.5-crop_x, (lat0-lat)/scale-.5-crop_y
        if min(np.min(px), np.min(py)) < 0 or np.max(px) >= grid.shape[1]-1 or np.max(py) >= grid.shape[0]-1:
            raise ValueError('Elevation sample outside the GeoTIFF window')
        return map_coordinates(grid, [np.atleast_1d(py), np.atleast_1d(px)], order=1)-40.5
    return sample


def encode_elevation(sample):
    x0, z0, step, width, depth = -6450, -11610, 30, 225, 171
    x, z = np.meshgrid(x0+np.arange(width)*step, z0+np.arange(depth)*step)
    levels = sample(x, z)
    mask = np.zeros_like(levels, dtype=bool)
    for left, right, top, bottom in WINDOWS:
        mask |= (x > left-180) & (x < right+180) & (z > top-180) & (z < bottom+180)
    values = np.rint(np.where(mask, levels, 0)*5).astype(np.int16)
    delta = np.diff(values, axis=1, prepend=np.zeros((depth, 1), dtype=np.int16))
    return [x0,z0,step,width,depth,base64.b64encode(delta.astype('<i2').tobytes()).decode('ascii')]


def park_rings(file, ident, ways, points):
    relation = ET.parse(file).find(f"relation[@id='{ident}']")
    return boundaries(relation, ways, points)


def within(point, pad=0):
    return any(inside_rect(point, rect, pad) for rect in WINDOWS)


def compile_map(tiles, garden_file, lake_file, elevation):
    nodes, ways = rows([*tiles, garden_file, lake_file])
    origin, used, legacy = area_features()
    p = {ident:project(raw,origin) for ident,(raw,tags) in nodes.items()}
    for ident in ways.keys() & legacy.keys():
        candidates = [q for f in legacy[ident] for q in f[5]]
        for ref in ways[ident][0]:
            point = p[ref]
            if within(point, 170):
                closest = min(candidates, key=lambda q:point_distance(point,q))
                if point_distance(point,closest)<1.55:
                    p[ref] = closest

    garden = park_rings(garden_file, GARDEN, ways, p)[0]
    reservoir = simplify(park_rings(lake_file, RESERVOIR, ways, p)[0], 4.5)
    sample = elevation_sampler(elevation, origin)
    features, details, levels, bridges = [], {}, {}, []
    ponds, paths, blocks, campuses = {}, {}, [], []
    main_roads = []
    street_nodes = {ref for refs,t in ways.values()
                    if t.get('highway') in ROAD_TYPES-PARK_WAYS-{'service'} for ref in refs}
    for ident,(refs,tags) in ways.items():
        if len(refs)<2:
            continue
        path = [p[r] for r in refs]
        x,z = centre(path)
        highway,name = tags.get('highway'),tags.get('name','')
        in_garden = -2990<x<-1740 and -11400<z<-9040 and inside_ring((x,z),garden)
        local = within((x,z))
        closed = len(refs)>3 and refs[0]==refs[-1]
        if highway in ROAD_TYPES and tags.get('area')!='yes':
            layer=road_layer(tags)
            if layer is None or tags.get('access')=='private':
                continue
            width=tags_number(tags.get('width'))
            lanes=tags_number(tags.get('lanes'))
            width=width or (lanes*3.25+.55 if lanes else ROAD_WIDTHS.get(highway,6))
            if in_garden and (highway in PARK_WAYS or highway=='service'):
                if length(path)>4 and layer in (0,1):
                    paths[ident]=[highway,round(min(width,4.3),1),path]
                continue
            if highway in PARK_WAYS:
                continue
            if highway=='service' and not name and (tags.get('service') in ('parking_aisle','driveway') or
                    length(path)<84 and sum(ref in street_nodes for ref in refs)<2):
                continue
            if not (in_garden and highway=='residential'):
                chunks = [leg for segment in extensions(path,legacy.get(ident))
                          for window in WINDOWS for leg in clip_line(segment,window) if length(leg)>5]
                for i,leg in enumerate(chunks):
                    key=ident if ident not in used and i==0 else f'botanic-road-{ident}-{i}'
                    info={k:tags[k] for k in SELECTED_ROAD_TAGS if k in tags}
                    info['width']=round(width,1)
                    if layer>0 and tags.get('bridge') not in ('no',None):
                        info['layer']=str(layer)
                        info['bridge']='yes'
                        bridges.append(key)
                    features.append(['road',key,name,highway,layer,leg])
                    details[key]=info
                    if name and layer==0:
                        main_roads.append(leg)
        if not closed or not local or ident in used:
            continue
        area=ring_area(path)
        if in_garden and tags.get('natural')=='water' and area>780:
            heights=sample(*np.array(path[:-1]).T)
            ponds[ident]=[round(float(np.percentile(heights,35))-.11,2),path]
        if (tags.get('leisure')=='park' or tags.get('landuse') in ('grass','forest')) and 2200<area<200000 and not in_garden:
            campuses.append(simplify(path,1.8))
        if area>145 and not in_garden and tags.get('building') not in (None,'no','roof','shed','service'):
            blocks.append((area,ident,tags,path,x,z))
    blocks.sort(reverse=True,key=lambda b:b[0])
    cells=defaultdict(int)
    for area,ident,tags,path,x,z in blocks:
        cell=(floor(x/185),floor(z/185))
        if cells[cell]>=3 or not any(nearest_leg((x,z),p)[0]<140 for p in main_roads
                                    if any(abs(X-x)<270 and abs(Z-z)<270 for X,Z in p)):
            continue
        cells[cell]+=1
        floors=tags_number(tags.get('building:levels'))
        height=tags_number(tags.get('height')) or (floors*3.12 if floors else min(36,4.8+area**.47*.52))
        features.append(['building',ident,tags.get('name',''),tags['building'],round(height,1),path])
        if floors:
            levels[ident]=floors
    stations={}
    for key,(station,entries) in ENTRANCES.items():
        centre_pt=p[station] if station in p else p[entries[0]]
        stations[key]=[centre_pt,[[*p[id],nodes[id][1].get('ref','A')] for id in entries]]
    data={
        'source':'OpenStreetMap contributors · Dongpu Reservoir and Hefei Metro Line 2',
        'garden':garden,'reservoir':reservoir,'ponds':ponds,'walks':paths,'greens':campuses,
        'gates':{k:p[v] for k,v in GATE_IDS.items()},'stations':stations,'bridges':bridges,
        'market':[p[r] for r in ways['807675487'][0]],
        'junctions':junctions(ways,p,JUNCTIONS,WINDOWS),'heights':encode_elevation(sample),
        'features':features,'roadDetails':details,'buildingLevels':levels,
    }
    file=ROOT/'src/assets/botanic-map.json'
    file.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
    print(f'Botanical Garden: {len(details)} street sections, {len(bridges)} bridge sections, '
          f'{sum(cells.values())} buildings, {len(paths)} walks, {len(ponds)} ponds, '
          f'{len(reservoir)} reservoir nodes, {file.stat().st_size:,} source bytes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--garden',type=Path,required=True)
    parser.add_argument('--reservoir',type=Path,required=True)
    parser.add_argument('--elevation',type=Path,required=True)
    parser.add_argument('tiles',nargs='+',type=Path)
    args=parser.parse_args()
    compile_map(args.tiles,args.garden,args.reservoir,args.elevation)
