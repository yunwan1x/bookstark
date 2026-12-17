#!/usr/bin/env python3
"""Compile the OSM tiles and Swan Lake polygon into the local district coordinates.

Use the OpenStreetMap 0.6 map exports covering the park, the adjacent block to the
north and the connecting roads to the south. The lake polygon is OSM relation
2338893, saved as Nominatim GeoJSON. All geometry is covered by the ODbL.
"""
import argparse
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (-1860, 1450, -4725, -2450)
ROAD_TYPES = {
    "motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link",
    "secondary", "secondary_link", "tertiary", "tertiary_link", "residential",
    "unclassified", "living_street", "service", "pedestrian", "footway", "cycleway",
    "path", "steps",
}
LAND_TYPES = {"grass", "forest", "recreation_ground", "meadow",
              "residential", "retail", "commercial", "orchard"}
LANDMARKS = {"88785654", "776678659", "776678673", "776678675", "308690228"}
TV_PARTS = {str(776678660 + j) for j in range(13)}
SELECTED_ROAD_TAGS = ("lanes", "width", "oneway", "junction", "bridge", "tunnel",
                      "maxspeed", "access", "motor_vehicle", "sidewalk", "sidewalk:left",
                      "sidewalk:right", "sidewalk:both", "cycleway", "lit")
ROAD_WIDTHS = {"path": 2.1, "steps": 2.4, "footway": 2.7, "cycleway": 3.5,
               "pedestrian": 4.8, "trunk": 13, "primary": 12, "secondary": 11,
               "tertiary": 8.5, "residential": 6.6, "unclassified": 6.6, "service": 4.6}


def rows(paths):
    nodes, ways = {}, {}
    for path in paths:
        xml = ET.parse(path).getroot()
        for element in xml:
            ident = element.get("id")
            tags = {tag.get("k"): tag.get("v") for tag in element.findall("tag")}
            if element.tag == "node":
                nodes[ident] = ((float(element.get("lon")), float(element.get("lat"))), tags)
            if element.tag == "way":
                ways[ident] = ([child.get("ref") for child in element.findall("nd")], tags)
    return nodes, ways


def project(lon_lat, origin):
    # Match the orientation and scale of the existing OSM metrics at the north edge.
    east, north = (a - b for a, b in zip(lon_lat, origin))
    return [round(94654.8 * east - 223.26 * north, 1),
            round(-192.31 * east - 110838.85 * north, 1)]


def in_bounds(point, margin=0):
    west, east, north, south = BOUNDS
    x, z = point
    return west - margin <= x <= east + margin and north - margin <= z <= south + margin


def close_to_basemap(point):
    # Keep one block of overlap so that the existing roads join the mapped extension.
    return math.hypot(*point) < 2875


def point_distance(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def centre(points):
    return [sum(values) / len(values) for values in zip(*points)]


def ring_area(points):
    return abs(sum(a[0]*b[1] - a[1]*b[0] for a, b in zip(points, points[1:]))) * .5


def tags_number(raw):
    try:
        return max(0, float(raw.split(" ")[0]))
    except (ValueError, AttributeError):
        return 0


def road_layer(tags):
    # These underground paths are kept out of the surface network.
    if tags.get("tunnel") not in (None, "no", "building_passage"):
        return None
    return int(tags.get("layer", "1" if tags.get("bridge") == "yes" else "0").split(";")[0])


def nearest_leg(point, path):
    best = (float("inf"), 0)
    for i, (a, b) in enumerate(zip(path, path[1:])):
        dx, dz = b[0] - a[0], b[1] - a[1]
        scale = dx * dx + dz * dz
        if not scale:
            continue
        f = min(1, max(0, ((point[0]-a[0])*dx + (point[1]-a[1])*dz) / scale))
        gap = point_distance(point, (a[0]+dx*f, a[1]+dz*f))
        if gap < best[0]:
            best = (gap, i+f)
    return best


def clip_road(path):
    west, east, north, south = BOUNDS
    out, line = [], []
    for a, b in zip(path, path[1:]):
        dx, dz = b[0]-a[0], b[1]-a[1]
        start, end = 0, 1
        for p, q in ((-dx, a[0]-west), (dx, east-a[0]), (-dz, a[1]-north), (dz, south-a[1])):
            if p == 0:
                if q < 0:
                    start, end = 1, 0
            elif p < 0:
                start = max(start, q/p)
            else:
                end = min(end, q/p)
        if start > end:
            if len(line) > 1:
                out.append(line)
            line = []
            continue
        pair = [[round(a[0]+dx*t, 1), round(a[1]+dz*t, 1)] for t in (start, end)]
        if not line or line[-1] != pair[0]:
            if len(line) > 1:
                out.append(line)
            line = [pair[0]]
        if pair[1] != line[-1]:
            line.append(pair[1])
    if len(line) > 1:
        out.append(line)
    return out


def reconnect(path, old):
    if not old:
        return [path]
    starts, ends = old[5][0], old[5][-1]
    start_gap, start_index = nearest_leg(starts, path)
    end_gap, end_index = nearest_leg(ends, path)
    if start_gap > 3.5 or end_gap > 3.5 or start_index > end_index:
        return []
    earlier = path[:math.ceil(start_index)]
    later = path[math.floor(end_index)+1:]
    return [part for part in (earlier+[starts], [ends]+later)
            if len(part)>1 and any(z < -2850 and not close_to_basemap((x,z)) for x,z in part)]


def street_furniture(features, details, nodes, tagged_nodes, ways):
    roads = [row for row in features if row[0] == "road" and row[4] == 0
             and row[3] not in {"steps", "path", "footway", "cycleway", "pedestrian"}]
    crossings, stops = [], []
    for ident, (_, tags) in tagged_nodes.items():
        kind, point = tags.get("highway"), nodes[ident]
        if kind not in {"crossing", "bus_stop"} or not in_bounds(point) or close_to_basemap(point):
            continue
        candidates = [(*nearest_leg(point, row[5]), row) for row in roads]
        if kind == "bus_stop":
            candidates = [candidate for candidate in candidates if candidate[2][2]]
        gap, position, road = min(candidates, key=lambda candidate: (candidate[0], not candidate[2][2]))
        line = road[5]
        index = min(len(line)-2, int(position))
        x, z = line[index]
        end_x, end_z = line[index+1]
        dx, dz = end_x-x, end_z-z
        yaw = math.atan2(dx, dz)
        width = tags_number(str(details[road[1]]["width"]))
        if kind == "crossing" and gap <= 2.6:
            crossings.append([*point, round(yaw, 4), width])
        if kind == "bus_stop" and tags.get("name") and gap < 35:
            side = 1 if ((point[0]-x)*dz-(point[1]-z)*dx) > 0 else -1
            stops.append([*point, round(yaw + side*math.pi/2, 4), tags["name"], ident])

    # Three surface approaches at the mapped Qimen and Huaining signal group.
    # The north leg uses the existing underground tunnel and has its own grade.
    arms = []
    for road_id, node_id, axis in [("526554834", "1030564667", 0),
                                   ("513484706", "4677452997", 0),
                                   ("478761872", "2940451616", 1)]:
        refs, tags = ways[road_id]
        assert tagged_nodes[node_id][1].get("highway") == "traffic_signals"
        x, z = nodes[node_id]
        a, b = nodes[refs[refs.index(node_id)-1]]
        yaw = math.atan2(a-x, b-z)
        width = tags_number(str(details[road_id]["width"]))
        arms.append([round(x+9.5*math.sin(yaw), 1), round(z+9.5*math.cos(yaw), 1),
                     round(yaw, 4), width, width, width*.5+1.65, axis, tags["name"], 3])
    return {"crossings": crossings, "busStops": stops, "junctions": [arms]}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("lake", type=Path, help="Nominatim polygon response containing OSM relation 2338893")
    parser.add_argument("tiles", nargs="+", type=Path, help="OSM XML map exports")
    args = parser.parse_args()
    base = json.loads((ROOT / "base/assets/district.json").read_text())
    old_ways = {str(row[1]): row for row in base["features"]}
    tagged_nodes, ways = rows(args.tiles)
    nodes = {key: project(lon_lat, base["origin"]) for key, (lon_lat, _) in tagged_nodes.items()}
    snapped = {}
    for ident, (refs, tags) in ways.items():
        old = old_ways.get(ident)
        if not old or old[0] != "road" or not tags.get("highway"):
            continue
        for ref in refs:
            point = nodes[ref]
            best = min(old[5], key=lambda p: point_distance(p, point))
            if point_distance(best, point) < 2:
                snapped[ref] = best
    nodes.update(snapped)

    lake = next(r for r in json.loads(args.lake.read_text()) if int(r["osm_id"]) == 2338893)
    outer, *islands = [[project(point, base["origin"]) for point in path]
                       for path in lake["geojson"]["coordinates"]]
    features, roads, levels, parts = [], {}, {}, {}
    for ident, (refs, tags) in ways.items():
        points = [nodes[ref] for ref in refs]
        if len(points) < 2 or not any(in_bounds(p) and not close_to_basemap(p) for p in points):
            continue
        tag = tags.get("highway")
        name = tags.get("name", "")
        if tag in ROAD_TYPES:
            layer = road_layer(tags)
            if layer is None:
                continue
            if not name and tag in {"footway", "path", "steps", "service"}:
                pos = centre(points)
                if min(point_distance(pos, p) for p in outer[::3]) > 230 and pos[1] > -3070:
                    continue
            if len(points) <= 2 and point_distance(*points) < 1.8:
                continue
            info = {key: tags[key] for key in SELECTED_ROAD_TAGS if key in tags}
            if not tags_number(info.get("width")):
                info["width"] = ROAD_WIDTHS.get(tag, 6)
                if info.get("oneway") == "yes" and tag in {"primary", "secondary", "trunk"}:
                    info["width"] = max(6, 3.3 * tags_number(info.get("lanes")))
            original = old_ways.get(ident)
            if original and original[0] != "road":
                continue
            for i, line in enumerate(p for part in reconnect(points, original) for p in clip_road(part)):
                if not any(not close_to_basemap(p) for p in line) or point_distance(line[0],line[-1]) < 1:
                    continue
                key = ident if not original and i == 0 else f"swan-road-{ident}-{i}"
                roads[key] = info
                features.append(["road",key,name,tag,layer,line])
            continue
        if refs[0] != refs[-1] or len(points)<4:
            continue
        if ident in LANDMARKS or ident in TV_PARTS:
            parts[ident] = {"points": points, "levels": tags_number(tags.get("building:levels")),
                            "name": name}
            continue
        if ident in old_ways:
            continue
        area = ring_area(points)
        if tags.get("building") and area >= 45:
            count = tags_number(tags.get("building:levels"))
            height = tags_number(tags.get("height")) or (count * 3.25 if count else 0)
            features.append(["building",ident,name,tags["building"],round(height,1),points])
            if count:
                levels[ident] = count
        elif tags.get("leisure") == "park" or tags.get("landuse") in LAND_TYPES:
            if area >= 150:
                features.append(["land",ident,name,tags.get("landuse", "recreation_ground"),0,points])

    stations = {key: nodes[value] for key, value in {
        "swanA": "9434711373", "swanB": "9434711372", "swanC": "9434711371", "swanTheatreMetro": "8484762197",
        "swanLibrary": "7093187766", "swanEastMetro": "9434711375",
    }.items() if value in nodes}
    assert len(outer) >= 350 and len(islands) == 3 and len(features) >= 300
    pond_refs, _ = ways["290170311"]
    data = {"bounds": BOUNDS, "source": "OpenStreetMap contributors · relation 2338893",
            "outer": outer, "islands": islands, "features": features, "roadDetails": roads,
            "buildingLevels": levels, "parts": parts, "stations": stations,
            "street": street_furniture(features, roads, nodes, tagged_nodes, ways),
            "theatrePond": [nodes[ref] for ref in pond_refs]}
    output = ROOT / "src/assets/swan-map.json"
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(features)} mapped features, {len(roads)} roads, {len(parts)} landmark parts, "
          f"{len(outer)} shoreline vertices and {len(islands)} mapped islands")


if __name__ == "__main__":
    main()
