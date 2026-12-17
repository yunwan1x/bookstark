#!/usr/bin/env python3
"""Join OpenStreetMap's Feicui Lake and western streets to the existing metre grid."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_swan_map import (
    LAND_TYPES, ROAD_TYPES, ROAD_WIDTHS, SELECTED_ROAD_TAGS,
    nearest_leg, point_distance, project, ring_area, road_layer, rows, tags_number,
)


ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (-4000, -2180, -700, 2225)
LAKE = "1300837"
PARK = "859830385"
FOOTBRIDGES = ("330070947", "835974847")
ROAD_BRIDGE = "89416280"
WEST_GATE = "3358975564"
HOTEL = "1516079416"
SPECIAL = {PARK, *FOOTBRIDGES, "87472951", "87474066", HOTEL}


def in_bounds(point, overlap=0):
    west, east, north, south = BOUNDS
    x, z = point
    return west-overlap <= x <= east+overlap and north-overlap <= z <= south+overlap


def outside(point):
    return math.hypot(*point) >= 2999.2


def clip_line(path):
    west, east, north, south = BOUNDS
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
            if len(line) > 1:
                result.append(line)
            line = []
            continue
        pair = [[round(a[0]+dx*t, 1), round(a[1]+dz*t, 1)] for t in (low, high)]
        if not line or line[-1] != pair[0]:
            if len(line) > 1:
                result.append(line)
            line = [pair[0]]
        if pair[1] != line[-1]:
            line.append(pair[1])
    if len(line) > 1:
        result.append(line)
    return result


def extensions(path, sections):
    if not sections:
        return [path]
    covered = []
    for road in sections:
        first, last = road[5][0], road[5][-1]
        start_gap, start = nearest_leg(first, path)
        end_gap, end = nearest_leg(last, path)
        if start_gap > 5 or end_gap > 5:
            return []
        covered.append((start, end, first, last) if start <= end else (end, start, last, first))
    result, end, endpoint = [], 0, None
    for start, finish, first, last in sorted(covered):
        if start >= end:
            start_nodes = [] if endpoint is None else [endpoint]
            start_index = 0 if endpoint is None else math.floor(end)+1
            result.append(start_nodes + path[start_index:math.ceil(start)] + [first])
        if finish > end:
            end, endpoint = finish, last
    return [*result, [endpoint]+path[math.floor(end)+1:]] if endpoint is not None else []


def join_outer(relation, ways, points):
    boundary = {"outer": [], "inner": []}
    for node in relation.findall("member[@type='way']"):
        role = node.get("role")
        path = ways[node.get("ref")][0]
        if role in boundary:
            if path[0] != path[-1]:
                raise ValueError("Expected closed Feicui Lake shoreline ways")
            boundary[role].append([points[key] for key in path])
    if len(boundary["outer"]) != 1 or not boundary["inner"]:
        raise ValueError("The lake outline or island is missing")
    return boundary["outer"][0], boundary["inner"]


def compile_map(tiles, relation_path):
    base = json.loads((ROOT/"base/assets/district.json").read_text())
    existing = {str(f[1]): f for f in base["features"]}
    existing_roads = defaultdict(list)
    for feature in base["features"]:
        if feature[0] == "road":
            existing_roads[str(feature[1])].append(feature)
    tagged, ways = rows([*tiles, relation_path])
    points = {key: project(coords, base["origin"]) for key, (coords, _) in tagged.items()}
    for ident, (refs, tags) in ways.items():
        old = existing_roads.get(ident)
        if not old or not tags.get("highway"):
            continue
        legacy_points = [point for section in old for point in section[5]]
        for ref in refs:
            pt = points[ref]
            if in_bounds(pt, 60):
                old_pt = min(legacy_points, key=lambda p: point_distance(p, pt))
                if point_distance(old_pt, pt) < 1.30:
                    points[ref] = old_pt

    way = lambda ident: [points[key] for key in ways[ident][0]]
    relation = ET.parse(relation_path).find(f"relation[@id='{LAKE}']")
    outer, islands = join_outer(relation, ways, points)
    features, details, levels, trails = [], {}, {}, {}
    core_ways = {"tertiary", "secondary", "primary", "residential", "unclassified", "living_street",
                 "primary_link", "secondary_link", "tertiary_link", "trunk", "trunk_link"}
    for ident, (refs, tags) in ways.items():
        if ident in SPECIAL:
            continue
        path = [points[key] for key in refs]
        highway, name = tags.get("highway"), tags.get("name", "")
        kind = tags.get("building", "")
        if len(path) < 2:
            continue
        if highway in ("footway", "pedestrian", "path", "steps", "cycleway") and tags.get("bridge")!="yes":
            if any(in_bounds(p) and min(point_distance(p, q) for q in outer[::4]) < 110 for p in path):
                if path[0] != path[-1] and tags.get("area") != "yes":
                    trails[ident] = path
        if highway in ROAD_TYPES:
            layer = road_layer(tags)
            if layer is None or highway not in core_ways|{"service", "cycleway"}:
                continue
            for i,line in enumerate(line for patch in extensions(path, existing_roads.get(ident)) for line in clip_line(patch)):
                if len(line)<2 or not any(outside(p) for p in line) or point_distance(line[0],line[-1])<1.0:
                    continue
                key = ident if ident not in existing and i==0 else f"feicui-road-{ident}-{i}"
                info = {k:tags[k] for k in SELECTED_ROAD_TAGS if k in tags}
                if not tags_number(info.get("width")):
                    info["width"] = ROAD_WIDTHS.get(highway, 7.0)
                details[key] = info
                features.append(["road", key, name, highway, layer, line])
            continue
        if ident in existing or refs[0]!=refs[-1] or len(path)<4 or not any(in_bounds(p) and outside(p) for p in path):
            continue
        if kind and ring_area(path) >= 48:
            count = tags_number(tags.get("building:levels"))
            height = tags_number(tags.get("height")) or count*3.2
            if not height and kind not in ("hotel","school","dormitory"):
                height = 4.4 + min(32,ring_area(path)**.45*.80)
            features.append(["building",ident,name,kind,round(height,1),path])
            if count:
                levels[ident] = count
        elif tags.get("landuse") in LAND_TYPES and ring_area(path) >= 350:
            features.append(["land",ident,name,tags["landuse"],0,path])
    atlas = {"relation":LAKE,"bounds":BOUNDS,"outer":outer,"islands":islands,"park":way(PARK),
             "footbridges":{ident:way(ident) for ident in FOOTBRIDGES},"roadBridge":way(ROAD_BRIDGE),
             "campusGate":points[WEST_GATE],"hotel":way(HOTEL),"trails":trails,
             "features":features,"roadDetails":details,"buildingLevels":levels}
    destination = ROOT/"src/assets/feicui-map.json"
    destination.write_text(json.dumps(atlas,ensure_ascii=False,separators=(",",":"))+"\n")
    print(f"OSM {LAKE}: {len(outer)} shore vertices, {len(islands)} island, {len(trails)} shoreline paths, {len(features)} new city features")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("relation", type=Path)
    parser.add_argument("tiles", type=Path, nargs="+")
    args = parser.parse_args()
    compile_map(args.tiles,args.relation)
