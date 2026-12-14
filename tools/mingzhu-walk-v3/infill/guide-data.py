"""Keep sign facts for the region, including OSM point features omitted from ways.json."""
import json
import pathlib
from collections import Counter, defaultdict
import osmium
from extract import base, world
from pyproj import Transformer

convert = Transformer.from_crs(4326, 32650, always_xy=True)
west, north, east, south = world.bounds
gates = []

class Plazas(osmium.SimpleHandler):
    def node(self, n):
        if n.tags.get("barrier") != "toll_booth":
            return
        x, y = convert.transform(n.location.lon, n.location.lat)
        x, z = x - 521002.63, 3516162.91 - y
        if west < x < east and north < z < south:
            gates.append([str(n.id), round(x, 1), round(z, 1), n.tags.get("name", "")])

Plazas().apply_file(str(base / "anhui.osm.pbf"))
# Keep route numbers and posted restrictions, without changing the driving map.
tags = {}
samples = defaultdict(lambda: {"lanes": Counter(), "maxspeed": Counter()})
outgoing, incoming = defaultdict(list), defaultdict(list)

for way, info, path in json.loads((base / "ways.json").read_text()):
    if info.get("highway") not in ("motorway", "motorway_link", "trunk", "trunk_link"):
        continue
    kind = info["highway"]
    if kind.startswith("motorway"):
        if info.get("oneway") == "-1":
            path.reverse()
        for a, b in zip(path, path[1:]):
            outgoing[tuple(a)].append((tuple(b), kind))
            incoming[tuple(b)].append((tuple(a), kind))
    if kind.startswith("motorway") or info.get("bridge") == "yes" or "高架" in info.get("name", ""):
        for key, hist in samples[kind].items():
            if info.get(key, "").isdigit():
                hist[info[key]] += 1
    values = {key: info[key] for key in ("ref", "maxspeed", "maxheight", "hgv", "toll") if key in info}
    if values:
        tags[str(way)] = values
# Recover direction before clipping. Many approaches outside the driving
# polygon have their first interchange beyond the packaged map boundary.
def joins_highway(graph, point):
    todo, seen = [point], set()
    for node in todo:
        if node in seen:
            continue
        seen.add(node)
        for other, kind in graph[node]:
            if kind == "motorway":
                return True
            todo.append(other)
    return False

for gate in gates:
    point = tuple(gate[1:3])
    on, off = joins_highway(outgoing, point), joins_highway(incoming, point)
    gate.append("in" if on and not off else "out" if off and not on else "")
data = {"tolls": sorted(gates), "tags": tags, "samples": dict(samples)}
pathlib.Path(__file__).with_name("guide-data.json").write_text(
    json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n")
print("OSM guides", len(tags), "toll points", len(gates), Counter(n for _, _, _, n, _ in gates))
