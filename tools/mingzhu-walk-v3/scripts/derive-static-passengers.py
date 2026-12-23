"""Rebuild the optional parked representation from the existing traffic models.

Run from any directory using Blender 4.3.2:
  blender -b --factory-startup --disable-autoexec -t 1 \
    --python scripts/derive-static-passengers.py -- [--check]

The normal web build uses the checked-in result; it needs no Blender, other
packages or model downloads. This tool never rewrites either full-size model.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import struct
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/vehicles/static-passenger-shapes.js'
MODELS = {
    'sedan': (.77, '6b8169bd5ac1d42cc7094fb34ae5903dcea4ce95bd33f0c9c8824e55f4216a96',
              '5e325efc650ff90321a84c4c31dd3d69523d2d3d804740e38faf416df17289ee'),
    'suv': (.725, '9e0a16db062e09ff461b612d77512cd4d233afdc063ae0ac82e72c4b890754da',
            '2d79b0e12dad44dcd40a83be6284536bbdd7f05932b38a51428978046d4f674e'),
}
RULES = [
    ('paint', r'^body_shell$', .12),
    ('paint', r'^roof_panel$|^windscreen_pillar|^rear_pillar', 1.),
    ('paint', r'^mirror_cap', .19),
    ('glass', r'^cabin_glass$', 1.),
    ('trim', r'^window_posts$', 1.),
    ('trim', r'^hl_housing', .29),
    ('trim', r'^front_grille$|^tl_housing$', .28),
    ('trim', r'^mirror_stalk|^front_splitter$|^rocker', .16),
    ('trim', r'^upper_seal|^door_seam', .15),
    ('chrome', r'^grille_slat|^front_emblem|^lower_seal', .20),
    ('frontLamp', r'^hl_led', .33),
    ('frontLamp', r'^hl_strip', .22),
    ('rearLamp', r'^tl_bar|^tl_cluster', .23),
    ('interior', r'^interior_dash|^seat_back|^seat_headrest', .185),
]
ROLES = {'paint': 'car_paint', 'glass': 'car_glass', 'trim': 'car_trim',
         'chrome': 'car_chrome', 'frontLamp': 'car_headlight',
         'rearLamp': 'car_taillight', 'interior': 'car_interior'}
WHEELS = ['fl', 'fr', 'rl', 'rr']


def gltf_json(buf):
    size, = struct.unpack_from('<I', buf, 12)
    return json.loads(buf[20:20 + size])


def to_game(v):
    return Vector((v.x, v.z, -v.y))


def snapshot(obj):
    obj = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = obj.to_mesh()
    mesh.calc_loop_triangles()
    normal = obj.matrix_world.to_3x3().inverted().transposed()
    vertices = [to_game(obj.matrix_world @ v.co) for v in mesh.vertices]
    corners = [to_game(normal @ v.vector).normalized() for v in mesh.corner_normals]
    reverse = obj.matrix_world.to_3x3().determinant() < 0
    order = (0, 2, 1) if reverse else (0, 1, 2)
    faces = [(tuple(tri.vertices[i] for i in order), tuple(tri.loops[i] for i in order))
             for tri in mesh.loop_triangles]
    obj.to_mesh_clear()
    return vertices, corners, faces


def bvh(data):
    return BVHTree.FromPolygons(data[0], [ids for ids, _ in data[2]], all_triangles=True)


def samples(data):
    vertices, _, faces = data
    used = sorted(set(i for ids, _ in faces for i in ids))
    return [vertices[i] for i in used] + [sum((vertices[i] for i in ids), Vector()) / 3
                                         for ids, _ in faces]


def closest_normal(original, tree, pos, fallback):
    point, _, face, _ = tree.find_nearest(pos)
    vertices, normals, faces = original
    ids, loops = faces[face]
    a, b, c = (vertices[i] for i in ids)
    u, v, t = b - a, c - a, point - a
    uu, uv, vv = u.dot(u), u.dot(v), v.dot(v)
    det = uu * vv - uv * uv
    if det <= 1e-17:
        return fallback
    j = (vv * u.dot(t) - uv * v.dot(t)) / det
    k = (uu * v.dot(t) - uv * u.dot(t)) / det
    # Transfer the author's shading across the large curved panels, but
    # never borrow a normal from the opposite side of a nearby thin leaf.
    n = (normals[loops[0]] * (1 - j - k) + normals[loops[1]] * j + normals[loops[2]] * k).normalized()
    return n if n.dot(fallback) > .60 else fallback


def group_data(parts):
    indices, positions, directions = [], bytearray(), bytearray()
    known = {}
    for original, output, tree in parts:
        verts, normals, faces = output
        for ids, loops in faces:
            point = [verts[i] for i in ids]
            if (point[1] - point[0]).cross(point[2] - point[0]).length_squared < 1e-18:
                continue
            for pos, loop in zip(point, loops):
                normal = normals[loop]
                if tree is not None:
                    normal = closest_normal(original, tree, pos, normal)
                xyz = struct.pack('<3f', *pos)
                n = struct.pack('<3b', *(max(-127, min(127, round(v * 127))) for v in normal))
                key = xyz + n
                if key not in known:
                    known[key] = len(known)
                    positions.extend(xyz)
                    directions.extend(n)
                indices.append(known[key])
    assert len(known) < 65536
    buffer = positions + directions + struct.pack(f'<{len(indices)}H', *indices)
    return [len(known), len(indices) // 3, base64.b64encode(buffer).decode('ascii')]


def surface_materials(document):
    shapes = {}
    for m in document['materials']:
        pbr = m.get('pbrMetallicRoughness', {})
        extra = m.get('extensions', {})
        coat = extra.get('KHR_materials_clearcoat', {})
        shapes[m['name']] = [
            pbr.get('baseColorFactor', [1, 1, 1, 1]), pbr.get('metallicFactor', 1),
            pbr.get('roughnessFactor', 1), coat.get('clearcoatFactor', 0),
            coat.get('clearcoatRoughnessFactor', 0), m.get('emissiveFactor', [0, 0, 0]),
        ]
    out = {role: shapes[name] for role, name in ROLES.items()}
    # The production traffic applies the game's paint to the model, not
    # a multiply over the artist's sample gold/blue base tint.
    out['paint'][0] = [1, 1, 1, 1]
    return out


def derive(model, scale, auth_sha, packed_sha):
    original = ROOT / f'assets/models/car-{model}.glb'
    packed = ROOT / f'prebuilt/assets/car-{model}.glb'
    source = original.read_bytes()
    assert hashlib.sha256(source).hexdigest() == auth_sha
    assert hashlib.sha256(packed.read_bytes()).hexdigest() == packed_sha
    document = gltf_json(source)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(original), merge_vertices=True)
    parts = {name: [] for name in ROLES}
    receipt = {}
    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        picked = next((r for r in RULES if re.search(r[1], obj.name)), None)
        if obj.type != 'MESH' or picked is None:
            continue
        role, _, ratio = picked
        authored = snapshot(obj)
        if ratio < 1:
            control = obj.modifiers.new('Static traffic LOD', 'DECIMATE')
            control.ratio = ratio
            control.use_collapse_triangulate = True
            reduced = snapshot(obj)
            obj.modifiers.remove(control)
            tree = bvh(authored)
        else:
            reduced = authored
            tree = None
        parts[role].append((authored, reduced, tree))
        if obj.name == 'body_shell' or re.match(r'cabin_glass|roof_panel|hl_led|hl_housing|mirror_cap', obj.name):
            if tree is not None:
                reduced_tree = bvh(reduced)
                distances = sorted([reduced_tree.find_nearest(v)[3] for v in samples(authored)] +
                                   [tree.find_nearest(v)[3] for v in samples(reduced)])
                p95, maximum = distances[int(len(distances) * .95)], distances[-1]
            else:
                p95 = maximum = 0.
            assert maximum < .012, (model, obj.name, maximum)
            receipt[obj.name] = {'original': len(authored[2]), 'static': len(reduced[2]),
                                 'p95Metres': round(p95, 6), 'maxMetres': round(maximum, 6)}
    bpy.context.view_layer.update()
    wheel = [[round(v, 8) for v in to_game(bpy.data.objects['wheel_' + key].matrix_world.translation)]
             for key in WHEELS]
    assert all(pivot[1] > 0 for pivot in wheel)
    groups = {role: group_data(objects) for role, objects in parts.items()}
    counts = {role: part[1] for role, part in groups.items()}
    assert counts['glass'] == 144
    assert sum(counts.values()) + 498 <= 2600, counts
    return {'scale': scale, 'wheels': wheel, 'groups': groups}, surface_materials(document), {
        'sourceGlb': auth_sha, 'packedGlb': packed_sha, 'geometry': counts,
        'withSharedTyresAndContact': sum(counts.values()) + 498, 'fidelity': receipt,
    }


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true')
    args = args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    assert tuple(bpy.app.version) == (4, 3, 2), bpy.app.version
    models, receipts, materials = {}, {}, None
    for model, opts in MODELS.items():
        shape, shading, report = derive(model, *opts)
        models[model] = shape
        receipts[model] = report
        assert materials is None or materials == shading
        materials = shading
    # Include the two source hashes both in the proof and in the asset provenance.
    header = '// Generated by scripts/derive-static-passengers.py (Blender 4.3.2). Do not edit.\n'
    for model, r in receipts.items():
        header += f'// {model}: author GLB {r["sourceGlb"]}; packed GLB {r["packedGlb"]}.\n'
    compact = dict(separators=(',', ':'), ensure_ascii=True)
    script = header + 'export const staticPassengerMaterials=' + json.dumps(materials, **compact) + ';\n'
    script += 'export const staticPassengerShapes={\n'
    for model, shape in models.items():
        script += f'  {model}:' + json.dumps(shape, **compact) + ',\n'
    script += '};\n'
    result = script.encode('ascii')
    if args.check:
        assert OUT.read_bytes() == result, f'{OUT} differs from the reproducible derivation'
    else:
        OUT.write_bytes(result)
    print('STATIC_PASSENGER_PROOF ' + json.dumps({
        'blender': bpy.app.version_string, 'generatedBytes': len(result),
        'sha256': hashlib.sha256(result).hexdigest(), 'models': receipts,
    }, separators=(',', ':')), flush=True)


if __name__ == '__main__':
    main()
