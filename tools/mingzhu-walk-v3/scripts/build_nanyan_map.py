#!/usr/bin/env python3
"""Compile Nanyan Lake and its connecting streets from OpenStreetMap 0.6 XML."""
import argparse
import json
from collections import defaultdict
from pathlib import Path
import xml.etree.ElementTree as ET

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_feicui_map import extensions, join_outer
from .build_qingyuan_map import clip_line
from .build_swan_map import (LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
                            centre, point_distance, project, ring_area,
                            road_layer, rows, tags_number)

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (2100, 4420, -500, 2940)
LAKE = "10098285"
PARK = "89764855"
SPORT = "1305650562"
LIBRARY = "1461526314"
HALLS = ("1305650577", "1305650578", "1305650579", "1305650580", "1305650581")
BRIDGES = ("1305660089", "1305660091")
PITCH = "1305650564"
ENTRANCES = ("13986111650", "13986111651", "13986111652", "13986111653", "13986111654",
             "13986126267", "13986126268", "13986126269", "13986126270")
WALK_TYPES = {"footway", "steps", "cycleway", "pedestrian", "path"}


def within(point, margin=0):
    x, z = point
    west, east, north, south = BOUNDS
    return west-margin <= x <= east+margin and north-margin <= z <= south+margin


def inside(point, ring):
    x, z = point
    hit = False
    for (a,b), (c,d) in zip(ring,ring[1:]):
        if (b > z) != (d > z) and x < a + (c-a)*(z-b)/(d-b):
            hit = not hit
    return hit


def length(points):
    return sum(point_distance(a,b) for a,b in zip(points,points[1:]))


def compile_map(tiles):
    base = json.loads((ROOT/"base/assets/district.json").read_text())
    old_ids = {str(f[1]) for f in base["features"]}
    old_roads = defaultdict(list)
    for feature in base["features"]:
        if feature[0] == "road":
            old_roads[str(feature[1])].append(feature)
    nodes, ways = rows(tiles)
    points = {key:project(raw, base["origin"]) for key,(raw,_) in nodes.items()}
    for ident,(refs,tags) in ways.items():
        if ident not in old_roads or not tags.get("highway"):
            continue
        legacy = [point for feature in old_roads[ident] for point in feature[5]]
        for node in refs:
            p = points[node]
            if within(p,150):
                nearest = min(legacy,key=lambda q:point_distance(p,q))
                if point_distance(nearest,p) < 1.6:
                    points[node] = nearest

    relation = next(rel for tile in tiles if (rel := ET.parse(tile).find(
        f"relation[@id='{LAKE}']")) is not None)
    outer, islands = join_outer(relation,ways,points)
    ring = lambda key: [points[node] for node in ways[key][0]]
    boundary = ring(PARK)
    source_water = {m.get("ref") for m in relation.findall("member[@type='way']")}
    modelled = {PARK, SPORT, LIBRARY, PITCH, *HALLS, *BRIDGES, *source_water}
    features, details, levels, trails, ponds = [], {}, {}, {}, {}
    for ident,(refs,tags) in ways.items():
        if ident in modelled or len(refs) < 2:
            continue
        path = [points[node] for node in refs]
        if not any(within(p,120) for p in path):
            continue
        highway = tags.get("highway")
        name = tags.get("name","")
        closed = len(refs)>3 and refs[0]==refs[-1]
        in_park = inside(centre(path),boundary)
        if tags.get("natural")=="water" and closed and in_park:
            if ring_area(path)>=810:
                ponds[ident]=path
            continue
        if in_park and (highway in WALK_TYPES or highway=="service"):
            if tags.get("area")!="yes" and length(path)>=12:
                trails[ident]=[round(ROAD_WIDTHS.get(highway,3.6),1),path]
            continue
        if highway in ROAD_TYPES and tags.get("area")!="yes":
            layer=road_layer(tags)
            if layer is None or highway in WALK_TYPES:
                continue
            added=extensions(path,old_roads.get(ident))
            for i,line in enumerate(line for patch in added for line in clip_line(patch,BOUNDS)):
                if length(line)<7:
                    continue
                key=ident if ident not in old_roads and i==0 else f"nanyan-road-{ident}-{i}"
                info={k:tags[k] for k in SELECTED_ROAD_TAGS if k in tags}
                if "width" not in info:
                    lanes=tags_number(tags.get("lanes"))
                    info["width"]=round(max(3.3,lanes*3.25+.7),1) if lanes else (
                        11.2 if tags.get("oneway")=="yes" and highway=="trunk" else ROAD_WIDTHS.get(highway,6.5))
                features.append(["road",key,name,highway,layer,line])
                details[key]=info
            continue
        if ident in old_ids or not closed or not within(centre(path)):
            continue
        area=ring_area(path)
        if tags.get("building") and area>=85:
            floors=tags_number(tags.get("building:levels"))
            height=tags_number(tags.get("height")) or (floors*3.15 if floors else 4.5+min(30,area**.42*.8))
            features.append(["building",ident,name,tags["building"],round(height,1),path])
            if floors:
                levels[ident]=floors
        elif area>=2300 and tags.get("landuse") in LAND_TYPES:
            features.append(["land",ident,name,tags["landuse"],0,path])

    data={
        "relation":LAKE, "boundary":boundary, "outer":outer, "islands":islands,
        "ponds":ponds, "bridges":{key:ring(key) for key in BRIDGES},
        "trails":trails, "sport":ring(SPORT), "library":ring(LIBRARY),
        "halls":{key:ring(key) for key in HALLS}, "pitch":ring(PITCH),
        "exits":{key:points[key] for key in ENTRANCES},
        "features":features, "roadDetails":details, "buildingLevels":levels,
    }
    dest=ROOT/"src/assets/nanyan-map.json"
    dest.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
    print(f"OSM {LAKE}: {len(islands)} islands, {len(trails)} trails, {len(ponds)} ponds, "
          f"{len(features)} street and building features, {dest.stat().st_size:,} bytes")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tiles",type=Path,nargs="+")
    compile_map(parser.parse_args().tiles)
