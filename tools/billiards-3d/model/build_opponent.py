"""Build the offline billiards opponent from the pinned MakeHuman CC0 base.

Run with Blender in background mode. The input directory contains body.obj,
face.target, body.target, rig.json and weights.json from the pinned revision.
"""
import json
import math
import sys
import struct
from collections import defaultdict
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from detail_features import make_eyes, make_groom

input_dir, output, *appearance = map(Path, sys.argv[sys.argv.index("--") + 1:])
face_albedo = appearance[0] if appearance else None
profile_file = appearance[1] if len(appearance) > 1 else None
detail = json.loads(appearance[2].read_text()) if len(appearance) > 2 else None
recast_field = np.load(appearance[3])["offsets"] if len(appearance) > 3 else None
bpy.ops.wm.read_factory_settings(use_empty=True)

vertices, body_faces = [], []
group = ""
for line in (input_dir / "body.obj").read_text().splitlines():
    fields = line.split()
    if not fields:
        continue
    if fields[0] == "v":
        vertices.append(Vector(map(float, fields[1:4])))
    elif fields[0] == "g":
        group = fields[1]
    elif fields[0] == "f" and group == "body":
        body_faces.append(tuple(int(field.split("/")[0]) - 1 for field in fields[1:]))
for target in ("face.target", "body.target"):
    for line in (input_dir / target).read_text().splitlines():
        fields = line.split()
        if len(fields) == 4 and fields[0].isdigit():
            vertices[int(fields[0])] += Vector(map(float, fields[1:]))

indices = sorted({index for face in body_faces for index in face})
body_min = min(vertices[i].y for i in indices)
scale = 1.67 / (max(vertices[i].y for i in indices) - body_min)


def convert(point):
    return Vector((point.x * scale, -point.z * scale, (point.y - body_min) * scale))


def linear(value):
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4


def material(name, rgb, roughness, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*(linear(c) for c in rgb), 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


skin = material("Warm skin", (.84, .63, .53), .56)
hair = material("Espresso hair", (.091, .057, .045), .60)
hair_glint = material("Chestnut strand", (.13, .075, .060), .61)
white = material("Eye whites", (.72, .67, .63), .49)
iris = material("Brown iris", (.35, .205, .127) if profile_file else (.22, .107, .059), .49 if profile_file else .58)
pupil = material("Pupil", (.023, .017, .015), .72)
for mat, level in ((white, .26), (iris, .18), (pupil, .10), (hair, .24), (hair_glint, .24)):
    mat.node_tree.nodes.get("Principled BSDF").inputs["Specular IOR Level"].default_value = level
brow = material("Brow", (.105, .063, .054), .68)
footwear = material("Dark sandal", (.115, .070, .055), .65)
skin_node = skin.node_tree.nodes.new("ShaderNodeVertexColor")
skin_node.layer_name = "Complexion"
skin.node_tree.links.new(skin_node.outputs["Color"], skin.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])

definition = json.loads((input_dir / "rig.json").read_text())
bones = definition["bones"]
retained = {"root", "spine05", "spine03", "spine01", "neck01", "head"}
for side in ("L", "R"):
    for part in ("clavicle", "upperarm01", "lowerarm01", "wrist", "upperleg01", "lowerleg01", "foot",
                 *(f"finger{finger}-{joint}" for finger in range(1,6) for joint in range(1,4))):
        retained.add(f"{part}.{side}")


def retained_parent(name):
    while name and name not in retained:
        name = bones[name]["parent"]
    return name


def joint(name):
    points = definition["joints"][name]
    return sum((vertices[i] for i in points), Vector()) / len(points)


rig_data = bpy.data.armatures.new("Ruolan skeleton")
rig = bpy.data.objects.new("RuolanRig", rig_data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name in sorted(retained):
    source = bones[name]
    bone = rig_data.edit_bones.new(name)
    bone.head = convert(joint(source["head"]))
    bone.tail = convert(joint(source["tail"]))
for name in retained:
    parent = retained_parent(bones[name]["parent"])
    if parent:
        rig_data.edit_bones[name].parent = rig_data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

raw_weights = json.loads((input_dir / "weights.json").read_text())["weights"]
skin_weights = defaultdict(lambda: defaultdict(float))
for name, items in raw_weights.items():
    assigned = retained_parent(name)
    if assigned:
        for index, weight in items:
            skin_weights[index][assigned] += weight


def make_mesh(name, verts, faces, materials):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for mat in materials:
        data.materials.append(mat)
    for poly in data.polygons:
        poly.use_smooth = True
    return obj


def bind(obj, weights):
    groups = {name: obj.vertex_groups.new(name=name) for name in sorted(retained)}
    for index, entries in enumerate(weights):
        largest = sorted(entries.items(), key=lambda entry: entry[1], reverse=True)[:4]
        total = sum(weight for _, weight in largest)
        for name, weight in largest:
            groups[name].add([index], weight / total, "REPLACE")
    modifier = obj.modifiers.new("Skeletal skinning", "ARMATURE")
    modifier.object = rig
    obj.parent = rig


remap = {old: new for new, old in enumerate(indices)}
body = make_mesh("Ruolan body", [convert(vertices[i]) for i in indices],
                 [tuple(remap[i] for i in face) for face in body_faces], [skin])
bind(body, [skin_weights[i] or {"root": 1} for i in indices])
subdiv = body.modifiers.new("Smooth skin and material contours", "SUBSURF")
subdiv.levels = 1
bpy.context.view_layer.objects.active = body
bpy.ops.object.modifier_move_up(modifier=subdiv.name)
bpy.ops.object.modifier_apply(modifier=subdiv.name)


def smooth(low, high, value):
    t = max(0, min(1, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


colors = body.data.color_attributes.new(name="Complexion", type="FLOAT_COLOR", domain="POINT")
for index, vertex in enumerate(body.data.vertices):
    x, y, z = vertex.co.x / scale, vertex.co.z / scale + body_min, -vertex.co.y / scale
    ax = abs(x)
    blush = math.exp(-((ax - .48) / .25) ** 2 - ((y - 5.47) / .31) ** 2 - ((z - 1.15) / .43) ** 2) if y > 5 else 0
    lip = math.exp(-(x / .23) ** 4 - ((y - 5.31) / .10) ** 2 - ((z - 1.34) / .25) ** 2) if y > 5 else 0
    complexion = (.82 - .14 * lip, .63 - .22 * lip - .045 * blush, .53 - .16 * lip - .025 * blush)

    neckline = 3.56 - .63 * ((ax - .67) / .76) ** 2
    cup = min(z - .51, 1.45 - ax, y - 2.07, neckline - y)
    band = min(1.58 - ax, y - 2.04, 2.37 - y)
    strap_x = .61 - .17 * max(0, y - 3.10)
    strap = min(.105 - abs(ax - strap_x), y - 2.87, 4.24 - y, max(z - .39, -.20 - z))
    high_leg = -1.12 + min(ax, 1.70) * (.63 if z > .22 else .37)
    bottom = min(1.94 - ax, y - high_leg, .55 + ax * .075 - y)
    suit = smooth(-.065, .065, max(cup, band, strap, bottom))
    satin = (.44 + .035 * max(0,z), .077, .135)
    colors.data[index].color = (*(linear(old * (1 - suit) + new * suit)
                                  for old, new in zip(complexion, satin)), 1)



if face_albedo:
    face_material = material("Photographic complexion", (.82, .63, .53), .59)
    shader = face_material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = .50 if profile_file else .29
    texture = face_material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = bpy.data.images.load(str(face_albedo.resolve()))
    texture.image.colorspace_settings.name = "sRGB"
    texture.image.pack()
    face_material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    body.data.materials.append(face_material)
    face_uv = body.data.uv_layers.new(name="Frontal complexion")
    for polygon in body.data.polygons:
        points = [body.data.vertices[i].co for i in polygon.vertices]
        center = sum(points, Vector()) / len(points)
        if profile_file:
            if center.z > 1.403:
                polygon.material_index = 1
        elif 1.403 < center.z < 1.672 and abs(center.x) < .096 and center.y < -.072:
            polygon.material_index = 1
        for loop_index in polygon.loop_indices:
            point = body.data.vertices[body.data.loops[loop_index].vertex_index].co
            u = .5 + point.x / .335
            v = .5 + (point.z - 1.545) / .335
            if profile_file:
                front = smooth(.053, .113, -point.y)
                # Move ear and nape UVs into the neutral tone at the atlas
                # edges. This avoids dragging the portrait into a side view.
                boundary = .015 if point.x < 0 else .985
                u = boundary * (1 - front) + u * front
            face_uv.data[loop_index].uv = (u, v)

    for vertex in body.data.vertices:
        x, y, z = vertex.co
        if y >= -.124 or not 1.54 < z < 1.59:
            continue
        # Open the narrow rest-pose eyelids without changing the jaw, neck or rig.
        dx = (abs(x) - .031) / .017
        dz = (z - 1.5598) / .016
        influence = math.exp(-dx ** 4 - dz ** 4)
        vertex.co.z += (z - 1.5598) * .14 * influence
    body.data.update()


if profile_file:
    stations = json.loads(profile_file.read_text())["profile"]
    bounds = {}
    original = [vertex.co.copy() for vertex in body.data.vertices]
    for height, depth in stations:
        central = [-point.y for point in original
                   if abs(point.z - height) < .0052 and abs(point.x) < .019]
        if central:
            bounds[height] = max(-.018, min(.018, depth - max(central)))

    def profile_delta(height):
        # Match the major contour, without imprinting fine pixel or sample
        # fluctuations into the cheek, forehead or chin normals.
        window = [(math.exp(-.5 * ((height - h) / .016) ** 2), d)
                  for h, d in bounds.items() if abs(height - h) < .046]
        total = sum(weight for weight, _ in window)
        average = sum(weight * depth for weight, depth in window) / total if total else 0
        return max(-.008, min(.008, average))

    for vertex, point in zip(body.data.vertices, original):
        x, y, z = point
        if not 1.422 < z < 1.66 or y > -.05:
            continue
        x_weight = 1 - smooth(.018, .077, abs(x))
        depth_weight = smooth(.068, .124, -y)
        forehead = (1 - smooth(1.623, 1.66, z)) * smooth(1.429, 1.455, z)
        # The silhouette adjustment changes physical geometry in the sagittal
        # plane. Ear position, temple depth and animation weights stay intact.
        vertex.co.y -= profile_delta(z) * x_weight * depth_weight * forehead

        eye_x = abs(x) - .0305
        eye_y = z - 1.5600
        eye = math.exp(-(eye_x / .019) ** 4 - (eye_y / .011) ** 4) * smooth(.111, .133, -y)
        vertex.co.x += math.copysign(1, x) * eye_x * eye * (.23 if detail else .16)
        vertex.co.z += eye_y * eye * (-.12 if detail else .20)

        jaw = math.exp(-((z - 1.461) / .032) ** 4) * (1 - smooth(.052, .093, abs(x)))
        vertex.co.x *= 1 - .062 * jaw * depth_weight
    body.data.update()

    body.shape_key_add(name="Basis")
    blink = body.shape_key_add(name="Blink")
    for i, point in enumerate(body.data.vertices):
        x, y, z = point.co
        if -y < .121 or not 1.541 < z < 1.581:
            continue
        around = math.exp(-((abs(x) - .031) / .019) ** 4 - ((z - 1.561) / .012) ** 4)
        toward = 1.555 if z > 1.558 else 1.557
        blink.data[i].co.z += (toward - z) * around * (.91 if z > 1.558 else .55)


def recast_offset(point):
    if recast_field is None:
        return Vector()
    # Project into the same orthographic frame as the landmark fit.
    height, width, _ = recast_field.shape
    u = max(0, min(width - 1.0001, (.5 + point.x / .335) * (width - 1)))
    v = max(0, min(height - 1.0001, (.5 - (point.z - 1.545) / .335) * (height - 1)))
    x, y = int(u), int(v)
    dx, dy = u - x, v - y
    first = recast_field[y, x] * (1 - dx) + recast_field[y, x + 1] * dx
    second = recast_field[y + 1, x] * (1 - dx) + recast_field[y + 1, x + 1] * dx
    shift = first * (1 - dy) + second * dy
    front = smooth(.067, .119, -point.y)
    return Vector((float(shift[0]), float(shift[2]), -float(shift[1]))) * (.335 * front)


if recast_field is not None:
    # Apply the same rest-space change to each eyelid shape so a blink
    # preserves the new eye line and the original skeleton.
    offsets = [recast_offset(point.co) for point in body.data.vertices]
    if body.data.shape_keys:
        for key in body.data.shape_keys.key_blocks:
            for point, offset in zip(key.data, offsets):
                point.co += offset
    else:
        for point, offset in zip(body.data.vertices, offsets):
            point.co += offset
    body.data.update()


def sphere(name, center, radius, mat, bone):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=convert(Vector(center)))
    obj = bpy.context.object
    obj.name = name
    obj.scale = tuple(value * scale for value in (radius[0], radius[2], radius[1]))
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    bind(obj, [{bone: 1}] * len(obj.data.vertices))


def lock(name, points, radii, mat, bone="head", swept=False, anchor_ends=False):
    verts, faces = [], []
    ring = 12
    for index, (x, y, z) in enumerate(points):
        rx, rz = radii[index]
        center = Vector((x, y, z))
        tangent = (Vector(points[min(len(points) - 1, index + 1)]) -
                   Vector(points[max(0, index - 1)]))
        side = Vector((-tangent.y, tangent.x, 0)).normalized() if swept else Vector((1, 0, 0))
        for i in range(ring):
            angle = 2 * math.pi * i / ring
            offset = side * (rx * math.cos(angle)) + Vector((0, 0, rz * math.sin(angle)))
            verts.append(convert(center + offset))
        if index:
            for i in range(ring):
                j = (i + 1) % ring
                faces.append(((index - 1) * ring + j, index * ring + j, index * ring + i, (index - 1) * ring + i))
    faces.extend([tuple(range(ring)), tuple(reversed(range(len(verts) - ring, len(verts))))])
    obj = make_mesh(name, verts, faces, [mat])
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    mesh.to_mesh(obj.data)
    mesh.free()
    subdiv = obj.modifiers.new("Smooth curves", "SUBSURF")
    subdiv.levels = 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=subdiv.name)
    if anchor_ends:
        weights = []
        hair_colors = obj.data.color_attributes.new(name="Long hair fibers", type="FLOAT_COLOR", domain="POINT")
        for vertex in obj.data.vertices:
            x, y, z = vertex.co.x / scale, vertex.co.z / scale + body_min, -vertex.co.y / scale
            head = smooth(1.23, 1.49, vertex.co.z)
            weights.append({bone: head, "spine01": 1 - head})
            bands = .021 * math.sin(59 * abs(x) + 9 * z + y * 1.5)
            bands += .011 * math.sin(102 * abs(x) + 16 * z - y * .6)
            tint = .102 + bands
            hair_colors.data[vertex.index].color = (linear(tint), linear(.69 * tint),
                                                    linear(.53 * tint), 1.0)
        bind(obj, weights)
    else:
        bind(obj, [{bone: 1}] * len(obj.data.vertices))


def scalp_surface(angle, progress):
    front = (1 + math.cos(angle)) * .5
    if detail:
        edge = .94 + 1.29 * (1 - front) ** 1.36 + .13 * math.sin(angle + .36) * front
        temple = abs(math.atan2(math.sin(angle), math.cos(angle)))
        edge += .24 * math.exp(-((temple - 1.14) / .40) ** 2)
        if recast_field is not None:
            edge += .12 * math.sin(angle - .3) * front
        edge += .012 * math.sin(angle * 9 + .6) * front * progress ** 4
        phase = angle + .24 * math.sin(progress * 2.4)
        wave = .0009 * math.sin(phase * 56) * math.sin(math.pi * progress)
    elif profile_file:
        edge = 1.13 + 1.13 * (1 - front) ** 1.68 + .126 * math.sin(angle + .12) * front
        edge += .007 * math.sin(angle * 9) * front * progress ** 4
        phase = angle + .18 * math.sin(progress * 2.8) + .07 * progress ** 2
        wave = (.0017 * math.sin(phase * 56) + .0008 * math.sin(phase * 77)) * math.sin(math.pi * progress)
    else:
        edge = 2.27 - 1.12 * front ** 2.4 + .075 * math.sin(angle) * front
        wave = .004 * math.sin(angle * 41 + progress * 8.7) * math.sin(math.pi * progress)
    tilt = edge * max(.007, progress)
    radius = math.sin(tilt)
    point = Vector((
        (.823 + wave) * radius * math.sin(angle) - .024 * math.sin(progress * math.pi),
        5.82 + (1.075 + wave) * math.cos(tilt),
        .32 + (.99 + .165 * front + wave) * radius * math.cos(angle),
    ))
    normal = (point - Vector((0, 5.82, .32))).normalized()
    return point, normal


def fitted_hair():
    # A closed volume supports the groom at medium and long camera distances.
    vertices, faces = [], []
    rings, divisions = (56, 176) if profile_file else (28, 96)
    for ring in range(rings + 1):
        progress = ring / rings
        for index in range(divisions):
            angle = math.tau * index / divisions
            point, _ = scalp_surface(angle, progress)
            vertices.append(convert(point))
            if ring:
                current = ring * divisions + index
                following = ring * divisions + (index + 1) % divisions
                faces.append((current - divisions, following - divisions, following, current))
    faces.append(tuple(reversed(range(divisions))))
    scalp = make_mesh("Fitted side-part scalp", vertices, faces, [hair])
    mesh = bmesh.new()
    mesh.from_mesh(scalp.data)
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    mesh.to_mesh(scalp.data)
    mesh.free()
    scalp.data.materials[0].use_backface_culling = False
    bind(scalp, [{"head": 1}] * len(scalp.data.vertices))
    if profile_file:
        flow = material("Layered scalp and strands", (.12, .078, .061), .56)
        shader = flow.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Specular IOR Level"].default_value = .30
        color = flow.node_tree.nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Hair flow"
        flow.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
        scalp.data.materials[0] = flow
        texture_colors = scalp.data.color_attributes.new(name="Hair flow", type="FLOAT_COLOR", domain="POINT")
        for layer in range(rings + 1):
            t = layer / rings
            for sector in range(divisions):
                angle = math.tau * sector / divisions
                phase = angle + .18 * math.sin(t * 2.8) + .07 * t ** 2
                streak = (.009 * math.sin(phase * 56) + .006 * math.cos(phase * 77) +
                          .013 * math.sin(phase * 27 + t * 4)) * math.sin(math.pi * t)
                part_distance = math.atan2(math.sin(angle + .20 + .14 * t), math.cos(angle + .20 + .14 * t))
                part = math.exp(-(part_distance / .024) ** 2) * smooth(.22, .47, t) * (1 - smooth(.96, 1, t))
                rgb = (.102 + streak, .066 + streak * .73, .050 + streak * .62)
                vertex = texture_colors.data[layer * divisions + sector]
                vertex.color = (*(linear(a + b * part * .52) for a, b in zip(rgb, (.49, .34, .26))), 1)

    if detail:
        make_groom(detail["hair"], scalp_surface, convert, make_mesh, material, bind, linear)

    if recast_field is not None:
        long_hair = material("Combed shoulder-length hair", (.10,.07,.055), .58)
        nodes = long_hair.node_tree
        colors = nodes.nodes.new("ShaderNodeVertexColor")
        colors.layer_name = "Long hair fibers"
        nodes.links.new(colors.outputs["Color"], nodes.nodes.get("Principled BSDF").inputs["Base Color"])
        nodes.nodes.get("Principled BSDF").inputs["Specular IOR Level"].default_value = .27
        for side in (-1, 1):
            for index in range(5):
                offset = (index - 2) * .12
                ends = 2.84 + .17 * index + (.31 if side > 0 else 0)
                lock("Loose shoulder-length hair", [
                    (side * (.44 + offset * .26), 6.64, .34 - offset * .45),
                    (side * (.67 + offset * .43), 6.15, .235 - offset * .60),
                    (side * (.78 + offset * .61), 5.57, -.235 - offset * .64),
                    (side * (.75 + offset * .79), 5.03, -.19 - offset),
                    (side * (.88 + offset), 4.49, -.46 - offset),
                    (side * (1.01 + offset), 3.89, -.53 - offset),
                    (side * (1.12 + offset), ends, -.31 - offset),
                ], [(.022,.035),(.106,.112),(.121,.143),(.145,.18),(.14,.19),(.11,.14),(.012,.022)],
                    long_hair, swept=True, anchor_ends=True)
        return

    lock("Low twisted bun", [(.07,5.68,-.71),(.09,5.62,-.87),(.09,5.42,-.96),
                            (.13,5.22,-.96),(.12,5.02,-.83),(.11,4.94,-.73)],
         [(.16,.12),(.38,.30),(.52,.39),(.51,.38),(.34,.26),(.09,.10)], hair)
    for index in range(4):
        shift = (index - 1.5) * .13
        lock("Chignon ridges", [(.1+shift,5.60,-.86),(.02+shift,5.45,-1.30+.13*abs(shift)),
                               (.09+shift,5.29,-1.32+.12*abs(shift)),(.20+shift,5.12,-1.08)],
             [(.026,.022),(.026,.019),(.033,.018),(.008,.009)], hair_glint, swept=True)
    for side in (() if profile_file else (-1, 1)):
        lock("Loose temple hairs", [(side*.62,6.25,.99),(side*.70,6.09,.90),
                                    (side*.763,5.88,.74),(side*.784,5.66,.56)],
             [(.010,.009),(.015,.014),(.012,.011),(.002,.002)], hair, swept=True)


if face_albedo:
    fitted_hair()
else:
    # Closed three-dimensional hair silhouettes, with asymmetric long locks.
    lock("Crown", [(-.05, 6.94, .35), (-.04, 6.76, .39), (0, 6.38, .29),
                   (.01, 5.94, -.02), (.01, 5.48, -.20), (0, 4.98, -.30), (0, 4.46, -.26)],
         [(.045,.06), (.48,.59), (.81,.99), (.81,.82), (.81,.64), (.68,.54), (.23,.28)], hair)
    for sign in (-1, 1):
        for index in range(4):
            shift = index * .13
            lock("Long hair", [(sign*(.45+shift), 6.43, .41-shift),
                               (sign*(.76+shift*.5), 6.02, .30-shift),
                               (sign*(.83+shift*.42), 5.39, .23-shift),
                               (sign*(.69+shift*.88), 4.78, .13-shift),
                               (sign*(.91+shift*.56), 4.15, .29-shift),
                               (sign*(1.04+shift*.24), 3.62+index*.23, .31-shift)],
                 [(.12,.12), (.20,.28), (.22,.32), (.22,.28), (.15,.22), (.012,.025)],
                 hair if index % 3 else hair_glint)

    lock("Side part", [(-.32,6.72,.72),(-.17,6.55,1.16),(.01,6.45,1.29),
                       (.27,6.33,1.31),(.51,6.15,1.17),(.66,5.90,.98),(.72,5.58,.80)],
         [(.09,.11),(.19,.16),(.21,.14),(.18,.13),(.14,.09),(.09,.07),(.016,.018)], hair, swept=True)
    lock("Fringe", [(-.20,6.65,1.09),(-.39,6.50,1.20),(-.56,6.26,1.13),
                     (-.68,5.97,.95),(-.70,5.59,.81)],
         [(.16,.13),(.19,.13),(.15,.12),(.08,.09),(.022,.025)], hair, swept=True)
    for index in range(3):
        dx = index * .12
        lock("Shoulder wave", [(-.67-dx,6.27,.55),(-.80-dx,5.83,.61),(-.80-dx,5.36,.64),
                              (-.84-dx,4.87,.87),(-.99-dx,4.43,1.01),(-.88-dx,3.87,.88),
                              (-.68-dx,3.32+index*.19,.99)],
             [(.10,.12),(.13,.17),(.15,.16),(.16,.15),(.16,.16),(.11,.12),(.009,.01)],
             hair if index else hair_glint)

for sign in (-1, 1):
    eye_x = sign * .276
    if not detail:
        sphere("Eye", (eye_x, 5.793, 1.087), (.17,.13,.147), white, "head")
        sphere("Iris", (eye_x, 5.787, 1.216), (.069,.070,.026), iris, "head")
        sphere("Pupil", (eye_x, 5.789, 1.239), (.030,.036,.015), pupil, "head")
    if not face_albedo:
        lock("Eyebrow", [(sign*.115,5.988,1.321),(sign*.222,6.022,1.326),
                         (sign*.349,6.035,1.295),(sign*.48,5.988,1.231),(sign*.55,5.953,1.148)],
             [(.008,.006),(.027,.014),(.023,.012),(.014,.011),(.003,.005)], brow, swept=True)
    sphere("Sandal sole", (sign*1.49,-8.17,1.02), (.39,.095,.94), footwear, f"foot.{ 'L' if sign>0 else 'R'}")

if detail:
    make_eyes(detail["eye"], convert, make_mesh, material, bind, linear, recast_offset)

output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB",
                          export_animations=False, export_yup=True, export_materials="EXPORT", export_extras=bool(detail))


if face_albedo:
    # Blender's active vertex colors are exported on every primitive. The
    # photographic material already contains calibrated diffuse colors.
    data = output.read_bytes()
    size, = struct.unpack_from("<I", data, 12)
    gltf = json.loads(data[20:20 + size])
    face_index = next(i for i, mat in enumerate(gltf["materials"])
                      if mat["name"] == "Photographic complexion")
    for mesh in gltf["meshes"]:
        for primitive in mesh["primitives"]:
            if primitive["material"] == face_index:
                primitive["attributes"].pop("COLOR_0", None)
    descriptor = json.dumps(gltf, separators=(",", ":")).encode()
    descriptor += b" " * (-len(descriptor) % 4)
    payload = data[20 + size:]
    output.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20 + len(descriptor) + len(payload),
                                   len(descriptor), b"JSON") + descriptor + payload)
