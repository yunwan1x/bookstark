#!/usr/bin/env python3
"""Project the museum park's OSM ways and artwork nodes onto the existing city."""
import argparse
import json
from pathlib import Path
import xml.etree.ElementTree as ET

# Allow direct execution from the tool directory as well as package imports.
if not __package__:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    __package__ = "scripts"

from .build_swan_map import project, rows


ROOT = Path(__file__).resolve().parents[1]
PARK = "20987650"
BUILDINGS = ("318703618", "318703619", "318703617")
POOLS = ("318705304", "318705305", "318705306", "318705307")
ARTWORK = ("13063419788", "13063419790")
BRIDGE = "318705767"
GATE_WAYS = {"west": ("89380758", -1), "north": ("318704723", -1),
             "east": ("318704721", 0), "south": ("318704721", -1)}


def perimeter(relation, ways, points):
    remaining = [ways[m.get("ref")][0] for m in relation.findall("member[@role='outer']")]
    ring = list(remaining.pop(0))
    while remaining:
        for index, branch in enumerate(remaining):
            if branch[0] == ring[-1] or branch[-1] == ring[-1]:
                oriented = branch if branch[0] == ring[-1] else branch[::-1]
                ring.extend(oriented[1:])
                remaining.pop(index)
                break
        else:
            raise ValueError("The OpenStreetMap boundary could not be joined")
    if ring[0] != ring[-1]:
        raise ValueError("The OpenStreetMap boundary is open")
    return [points[key] for key in ring]


def within_ring(x, z, ring):
    return sum((a[1] > z) != (b[1] > z) and
               x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]
               for a, b in zip(ring, ring[1:])) % 2 == 1


def compile_map(area, full_relation):
    origin = json.loads((ROOT / "base/assets/district.json").read_text())["origin"]
    nodes, ways = rows([area, full_relation])
    points = {key: project(location, origin) for key, (location, _) in nodes.items()}
    relation = ET.parse(full_relation).find(f"relation[@id='{PARK}']")
    ring = perimeter(relation, ways, points)

    def way(ident):
        return [points[key] for key in ways[ident][0]]

    def on_campus(path):
        return sum(within_ring(*location, ring) for location in path) >= len(path) / 2

    paving, trails = {}, {}
    for ident, (refs, tags) in ways.items():
        if ident == BRIDGE or tags.get("highway") not in ("pedestrian", "footway", "steps", "path"):
            continue
        path = [points[key] for key in refs]
        if not on_campus(path):
            continue
        if tags.get("area") == "yes" and refs[0] == refs[-1]:
            paving[ident] = path
        elif tags.get("bridge") != "yes":
            trails[ident] = path
    gates = {key: way(ident)[index] for key, (ident, index) in GATE_WAYS.items()}
    atlas = {"relation": PARK, "ring": ring, "buildings": {ident: way(ident) for ident in BUILDINGS},
             "pools": {ident: way(ident) for ident in POOLS}, "paving": paving, "trails": trails,
             "sculptures": [points[ident] for ident in ARTWORK], "bridge": way(BRIDGE),
             "access": way("318704721"), "gates": gates}
    (ROOT / "src/assets/culture-park.json").write_text(json.dumps(atlas, separators=(",", ":")) + "\n")
    print(f"OSM {PARK}: {len(ring)} boundary points, {len(paving)} plazas, {len(trails)} paths, {len(gates)} approaches")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("area", type=Path, help="OSM map XML clipped around the museum park")
    parser.add_argument("relation", type=Path, help="OSM relation 20987650 full XML")
    args = parser.parse_args()
    compile_map(args.area, args.relation)
