"""Split just Xindi Centre's aggregate building into its four OSM parts."""
# © OpenStreetMap contributors, ODbL. Source /way/916230736 is the union.
# Keep swan-map.json untouched as the original survey. Reuse its 16 vertices
# exactly; the three extra shared nodes below use the same local 0.1 m grid.
# https://jddsg.com/poject/16/62.html describes five above-ground shopping
# levels. The OSM 6 is a building mass estimate, not six public sales floors.
OUTLINE = [[173,-3158.4],[171.5,-3212.7],[206.9,-3213.6],[206.6,-3223.7],
           [404.8,-3252.4],[404.3,-3238.7],[402.7,-3196.1],[396.2,-3170],
           [414.3,-3112.6],[392.6,-3105.8],[366.5,-3097.7],[356.4,-3103.9],
           [342.7,-3155.4],[242.5,-3141.8],[208.7,-3149.6],[208.4,-3159.4]]
# Nodes 3397783235, 3397783238, 3390634843. Not guessed tower rectangles.
INTERIOR = [[367.8,-3240],[366.2,-3197.5],[374.5,-3163.3]]
# Each ring follows its OSM way; indices refer to OUTLINE + INTERIOR.
PARTS = (
    ("776715368", "合肥银泰in77", 6, (6,7,18,9,10,11,12,13,14,15,2,3,4,5,16,17,6)),
    ("332629242", "新地中心 A座", 50, (1,2,15,0,1)),
    ("332629237", "新地中心 B座", 24, (16,5,6,17,16)),
    ("331960873", "新地中心 C座", 24, (18,7,8,9,18)),
)


def split_swan_in77(district):
    rows, levels = district["features"], district["buildingLevels"]
    parent = "916230736"
    indices = [i for i, row in enumerate(rows) if row[:2] == ["building", parent]]
    if len(indices) != 1 or levels.get(parent) != 50:
        raise ValueError("Expected the original 50-level Xindi envelope exactly once")
    i = indices[0]
    row = rows[i]
    if row[3:] != ["commercial", 240.2, OUTLINE + OUTLINE[:1]]:
        raise ValueError("Xindi source changed; verify its part topology again")
    ids = {key for key, *_ in PARTS}
    if ids.intersection(levels) or any(r[1] in ids for r in rows):
        raise ValueError("Xindi parts already present; do not duplicate")
    vertices = row[5][:-1] + INTERIOR
    parts = []
    for key, name, floors, refs in PARTS:
        # Use the envelope maximum only for the sole matching 50-level part.
        # Others follow the local 3.25 m/level convention (not surveyed heights).
        height = row[4] if floors == 50 else floors * 3.25
        parts.append(["building", key, name, "commercial", height, [vertices[j] for j in refs]])
    # All unrelated original feature indices, including the street network, stay put.
    rows[i] = parts[0]
    rows.extend(parts[1:])
    del levels[parent]
    levels.update({key: floors for key, _, floors, _ in PARTS})
