#!/usr/bin/env python3
"""Compile OpenStreetMap geometry for Anhui University's Qingyuan campus."""
import argparse
from collections import defaultdict
import json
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
from .build_swan_map import (
    LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
    centre, point_distance, project, ring_area, road_layer, rows, tags_number
)

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (-4810, -3110, 30, 2600)
CAMPUS = "20701346"
LIBRARY = "596492242"
STADIUM = "474264258"
GRANDSTAND = "486296718"
GYM = "486295750"
PLAZA = "487153533"
EXITS = ("8570567789", "8570567787", "8570567788")
PONDS = ("486300630", "1465787316", "1505510530", "486995657")
CUSTOM = {LIBRARY, STADIUM, GRANDSTAND, GYM, PLAZA, *PONDS}


def within(point, margin=0):
    west, east, north, south = BOUNDS
    x, z = point
    return west-margin <= x <= east+margin and north-margin <= z <= south+margin


def clip_line(path, bounds=BOUNDS):
    west, east, north, south = bounds
    result, line = [], []
    for a, b in zip(path, path[1:]):
        dx, dz = b[0]-a[0], b[1]-a[1]
        low, high = 0, 1
        for p, q in ((-dx, a[0]-west), (dx, east-a[0]), (-dz, a[1]-north), (dz, south-a[1])):
            if p < 0:
                low = max(low, q/p)
            elif p > 0:
                high = min(high, q/p)
            elif q < 0:
                low, high = 1, 0
        if low > high:
            if len(line)>1:
                result.append(line)
            line=[]
            continue
        pair=[[round(a[0]+dx*t,1),round(a[1]+dz*t,1)] for t in (low,high)]
        if not line or line[-1]!=pair[0]:
            if len(line)>1:
                result.append(line)
            line=[pair[0]]
        if line[-1]!=pair[1]:
            line.append(pair[1])
    if len(line)>1:
        result.append(line)
    return result


def boundaries(relation, ways, points):
    members = relation.findall("member[@type='way'][@role='outer']")
    remaining = [ways[m.get("ref")][0][:] for m in members]
    rings = []
    while remaining:
        ring = remaining.pop(0)
        while ring[-1] != ring[0]:
            for i, section in enumerate(remaining):
                if ring[-1] in (section[0], section[-1]):
                    remaining.pop(i)
                    ring.extend(section[1:] if ring[-1] == section[0] else section[-2::-1])
                    break
            else:
                raise ValueError("Unclosed campus boundary")
        rings.append([points[node] for node in ring])
    return rings


def source_id(key):
    extra = re.fullmatch(r"feicui-road-(\d+)-\d+", str(key))
    return extra[1] if extra else str(key)


def compile_map(relation_path, tiles):
    base = json.loads((ROOT/"base/assets/district.json").read_text())
    feicui = json.loads((ROOT/"src/assets/feicui-map.json").read_text())
    existing = base["features"] + feicui["features"]
    old_ids = {str(f[1]) for f in existing}
    old_roads = defaultdict(list)
    for row in existing:
        if row[0] == "road":
            old_roads[source_id(row[1])].append(row)
    nodes, ways = rows([relation_path,*tiles])
    points = {key:project(raw,base["origin"]) for key,(raw,_) in nodes.items()}
    for ident,(refs,tags) in ways.items():
        legacy = old_roads.get(ident)
        if not legacy or not tags.get("highway"):
            continue
        candidates = [p for f in legacy for p in f[5] if within(p,130)]
        if not candidates:
            continue
        for node in refs:
            p=points[node]
            if within(p,60):
                nearest=min(candidates,key=lambda q:point_distance(p,q))
                if point_distance(nearest,p)<1.45:
                    points[node]=nearest

    relation = ET.parse(relation_path).find(f"relation[@id='{CAMPUS}']")
    campus = boundaries(relation,ways,points)
    features, details, levels, footways = [], {}, {}, []
    for ident,(refs,tags) in ways.items():
        if ident in CUSTOM or len(refs)<2:
            continue
        path=[points[node] for node in refs]
        if not any(within(p,45) for p in path):
            continue
        highway, name=tags.get("highway"),tags.get("name","")
        kind=tags.get("building","")
        if highway in ("footway","pedestrian","path","steps","cycleway"):
            if ident not in old_ids and len(path)>=2 and tags.get("area")!="yes":
                for line in clip_line(path):
                    if sum(point_distance(a,b) for a,b in zip(line,line[1:]))>=8:
                        footways.append([name,round(ROAD_WIDTHS.get(highway,2.4),1),line])
            continue
        if highway in ROAD_TYPES:
            layer=road_layer(tags)
            if layer is None or highway in ("motorway","trunk","trunk_link"):
                continue
            patches=extensions(path,old_roads.get(ident))
            for i,line in enumerate(line for patch in patches for line in clip_line(patch)):
                length=sum(point_distance(a,b) for a,b in zip(line,line[1:]))
                if length<6:
                    continue
                key=ident if ident not in old_roads and i==0 else f"qingyuan-road-{ident}-{i}"
                info={k:tags[k] for k in SELECTED_ROAD_TAGS if k in tags}
                info.setdefault("width",ROAD_WIDTHS.get(highway,6.5))
                if (name in ("至坚路","独秀大道") or highway=="service") and all(x<-3600 and 500<z<2120 for x,z in line):
                    info.setdefault("access","private")
                features.append(["road",key,name,highway,layer,line])
                details[key]=info
            continue
        if ident in old_ids or refs[0]!=refs[-1] or len(refs)<4:
            continue
        if not within(centre(path),0):
            continue
        if kind and ring_area(path)>=70:
            floors=tags_number(tags.get("building:levels"))
            height=tags_number(tags.get("height")) or (floors*3.15 if floors else 4.8+min(20,ring_area(path)**.41*.73))
            features.append(["building",ident,name,kind,round(height,1),path])
            if floors:
                levels[ident]=floors
        elif ring_area(path)>620 and tags.get("landuse") in LAND_TYPES:
            features.append(["land",ident,name,tags["landuse"],0,path])

    ring=lambda ident:[points[node] for node in ways[ident][0]]
    atlas={"relation":CAMPUS,"boundary":campus,"library":ring(LIBRARY),"gym":ring(GYM),
           "grandstand":ring(GRANDSTAND),"track":ring(STADIUM),"plaza":ring(PLAZA),
           "ponds":{k:ring(k) for k in PONDS},"exits":[[ident,*points[ident]] for ident in EXITS],
           "paths":footways,"features":features,"roadDetails":details,"buildingLevels":levels}
    (ROOT/"src/assets/qingyuan-map.json").write_text(json.dumps(atlas,ensure_ascii=False,separators=(",",":"))+"\n")
    print(f"OSM {CAMPUS}: {len(campus)} campus boundaries, {len(footways)} paths, {len(features)} surface features, {len(EXITS)} entrances")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("relation",type=Path)
    parser.add_argument("tiles",type=Path,nargs="+")
    args=parser.parse_args()
    compile_map(args.relation,args.tiles)
