#!/usr/bin/env python3
"""
Blender 4.5 LTS procedural high-craft 3D asset generator for Mingzhu Walk v3.0.
Generates uncompressed smooth-shaded PBR GLB assets (for zero-dependency Three.js GLTFLoader):
  - car-sedan.glb, car-suv.glb, car-sport.glb  (curved subsurf automotive bodies + 4 separate wheel assemblies)
  - char-0.glb .. char-3.glb                   (sculpted articulated human outfits matching Vle IK pivots)
  - street-props.glb                           (modern LED street lamp, bench, planter, bollard, bin, shared bike, bus shelter)

Coordinate convention:
  In Blender: +X = left/right, -Y = forward (becomes +Z in Three.js with export_yup=True), +Z = up (becomes +Y in Three.js).
"""
import math
import pathlib
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = pathlib.Path(__file__).resolve().parents[1] / "assets" / "models"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, coat_rough=0.08,
             emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'HASHED'
    return mat


def set_smooth(obj):
    if obj.type != 'MESH':
        return
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_subsurf(obj, levels=2):
    mod = obj.modifiers.new("Subsurf", 'SUBSURF')
    mod.levels = levels
    mod.render_levels = levels


def add_bevel(obj, width=0.02, segments=2):
    mod = obj.modifiers.new("Bevel", 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(32)


def link_obj(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        assign_mat(obj, mat)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    set_smooth(obj)
    return link_obj(obj, parent)


def make_cyl(name, radius_bottom, radius_top, depth, segs=18, loc=(0, 0, 0), rot=(0, 0, 0),
             mat=None, parent=None, scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=radius_bottom, radius2=radius_top, depth=depth
    )
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        assign_mat(obj, mat)
    set_smooth(obj)
    return link_obj(obj, parent)


def make_sphere(name, radius, segs=18, rings=12, loc=(0, 0, 0), scale=(1, 1, 1),
                rot=(0, 0, 0), mat=None, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        assign_mat(obj, mat)
    set_smooth(obj)
    return link_obj(obj, parent)


def make_loft(name, stations, mat=None, subsurf=2, parent=None):
    """
    Create a closed smooth lofted mesh from longitudinal stations.
    Each station is (y_pos, [(x, z), ...]) ordered counter-clockwise around the cross section.
    All stations must have the same number of points.
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for y_pos, pts in stations:
        ring = [bm.verts.new((x, y_pos, z)) for (x, z) in pts]
        rings.append(ring)
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            try:
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            except ValueError:
                pass
    # Cap front & rear
    try:
        bm.faces.new(list(reversed(rings[0])))
    except ValueError:
        pass
    try:
        bm.faces.new(rings[-1])
    except ValueError:
        pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat:
        assign_mat(obj, mat)
    if subsurf > 0:
        add_subsurf(obj, levels=subsurf)
    set_smooth(obj)
    return link_obj(obj, parent)


def export_glb(filepath):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_animations=False,
        export_draco_mesh_compression_enable=False,
        export_materials='EXPORT',
    )


# =============================================================================
# 1. SCULPTED AUTOMOTIVE VEHICLES (Sedan / SUV / Sport)
# =============================================================================

def car_section(hw_bot, hw_belt, hw_roof, z_bot, z_belt, z_roof):
    """
    Generate a 12-point symmetric cross-section in (X, Z) order:
    sill-right -> lower-fender-right -> belt-right -> shoulder-right -> roof-edge-right -> roof-crown-right
    -> roof-crown-left -> roof-edge-left -> shoulder-left -> belt-left -> lower-fender-left -> sill-left
    """
    z_low = z_bot
    z_mid = z_low + (z_belt - z_low) * 0.48
    z_sh = z_belt + (z_roof - z_belt) * 0.14
    hw_mid = hw_belt * 1.02
    hw_sh = hw_belt * 0.94
    hw_rc = hw_roof * 0.45
    z_rc = z_roof + (z_roof - z_belt) * 0.08
    return [
        (hw_bot, z_low),
        (hw_mid, z_mid),
        (hw_belt, z_belt),
        (hw_sh, z_sh),
        (hw_roof, z_roof),
        (hw_rc, z_rc),
        (-hw_rc, z_rc),
        (-hw_roof, z_roof),
        (-hw_sh, z_sh),
        (-hw_belt, z_belt),
        (-hw_mid, z_mid),
        (-hw_bot, z_low),
    ]


def build_wheel_assembly(name, radius, width, loc, side, mats, parent):
    """Build a realistic tire + 5-twin-spoke alloy rim + brake rotor + red caliper."""
    hub = bpy.data.objects.new(name, None)
    hub.location = loc
    link_obj(hub, parent)

    # Sculpted rounded tire profile via lathe/torus + sidewall cylinder
    bm = bmesh.new()
    segs_u = 24
    segs_v = 10
    r_inner = radius * 0.61
    r_mid = (radius + r_inner) * 0.5
    half_w = width * 0.5
    profile = []
    for j in range(segs_v):
        ang = (j / segs_v) * 2.0 * math.pi
        # Flatten outer tread slightly for realistic road contact
        cx = math.cos(ang) * half_w
        cz = math.sin(ang) * (radius - r_inner) * 0.5
        if cz > 0:
            cz = cz * 0.96 + (radius - r_inner) * 0.02
        profile.append((cx, r_mid + cz))
    rings = []
    for i in range(segs_u):
        a = (i / segs_u) * 2.0 * math.pi
        ca, sa = math.cos(a), math.sin(a)
        ring = [bm.verts.new((px, pr * sa, pr * ca)) for (px, pr) in profile]
        rings.append(ring)
    for i in range(segs_u):
        r0 = rings[i]
        r1 = rings[(i + 1) % segs_u]
        for j in range(segs_v):
            jn = (j + 1) % segs_v
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tmesh = bpy.data.meshes.new(name + "_tire")
    bm.to_mesh(tmesh)
    bm.free()
    tire = bpy.data.objects.new(name + "_tire", tmesh)
    assign_mat(tire, mats["tire"])
    set_smooth(tire)
    link_obj(tire, hub)

    # A narrow silver barrel with a recessed dark hub leaves the spokes visible.
    make_cyl(name+"_barrel", r_inner*1.01, r_inner*1.01, width*.63, segs=24,
             rot=(0,math.pi/2,0), mat=mats["rim"], parent=hub)
    make_cyl(name+"_inner", r_inner*.95, r_inner*.95, width*.66, segs=24,
             rot=(0,math.pi/2,0), mat=mats["trim"], parent=hub)
    # Center hub cap
    make_cyl(
        name + "_cap", radius * 0.16, radius * 0.14, width * 0.24, segs=14,
        loc=(side * width * 0.34, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["chrome"], parent=hub
    )
    # 5 twin-spokes
    spoke_len = r_inner * 1.01
    for k in range(5):
        base_ang = k * (2.0 * math.pi / 5.0)
        for off in (-0.11, 0.11):
            ang = base_ang + off
            sy = math.sin(ang) * spoke_len * 0.52
            sz = math.cos(ang) * spoke_len * 0.52
            make_box(
                f"{name}_spoke_{k}_{off:.2f}",
                (width * 0.11, radius * 0.06, spoke_len * 0.93),
                loc=(side * width * 0.41, sy, sz),
                rot=(-ang, 0, 0),
                mat=mats["rim"], parent=hub
            )
    # Brake disc & red caliper slightly inset behind spokes
    make_cyl(
        name + "_disc", r_inner * 0.74, r_inner * 0.74, 0.035, segs=18,
        loc=(side * width * 0.295, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["disc"], parent=hub
    )
    make_box(
        name + "_caliper", (0.014, 0.072, 0.10),
        loc=(side * width * 0.348, 0.13, 0.04),
        mat=mats["caliper"], bevel=0.012, parent=hub
    )
    return hub


def coachwork(cfg, mats, root, kind):
    # Keep the surveyed axle, mirror, lamp and plate centres. The sill needs
    # wheel openings, not a bump under the whole floor at each axle.
    radius, width = cfg["wheel_r"], cfg["half_width"]
    rings = cfg["body_stations"]
    nose, tail = rings[0][0], rings[-1][0]
    extended = [rings[0], (nose + .031, rings[0][1]), *rings[1:-1],
                (tail - .031, rings[-1][1]), rings[-1]]
    shell = make_loft("body_shell", extended, mats["paint"], 2, root)
    bpy.context.view_layer.objects.active = shell
    bpy.ops.object.modifier_apply(modifier=shell.modifiers[0].name)
    for side in (-1, 1):
        for longitudinal in (cfg["front_axle_y"], cfg["rear_axle_y"]):
            r = radius + .046
            bore = make_cyl("wheel_opening", r, r, .83, 40,
                            (side * width, longitudinal, radius), (0, math.pi / 2, 0))
            for face in bore.data.polygons:
                face.use_smooth = False
            modifier = shell.modifiers.new("Wheel relief", 'BOOLEAN')
            modifier.operation = 'DIFFERENCE'
            modifier.object = bore
            bpy.ops.object.modifier_apply(modifier=modifier.name)
            bpy.data.objects.remove(bore, do_unlink=True)
    add_bevel(shell, .008, 2)
    bpy.context.view_layer.update()
    # Sample the real fender surface so the reveals follow the body curvature.
    def trim(name, points, depth, material):
        curve = bpy.data.curves.new(name, type='CURVE')
        curve.dimensions = '3D'
        curve.bevel_depth = depth
        curve.bevel_resolution = 0
        spline = curve.splines.new('POLY')
        spline.points.add(len(points) - 1)
        for p, xyz in zip(spline.points, points):
            p.co = (*xyz, 1)
        obj = link_obj(bpy.data.objects.new(name, curve), root)
        assign_mat(obj, material)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target='MESH')
        # Curve conversion supplies unused UVs, which prevent material batching.
        for uv in list(obj.data.uv_layers):
            obj.data.uv_layers.remove(uv)
        obj.select_set(False)

    for side in (-1, 1):
        for y in ([-.82, .10, .96] if kind != "sport" else [-.75, .63]):
            edge = []
            for i in range(14):
                z = cfg["z_floor"] + .065 + (cfg["belt_z"] - .11 - cfg["z_floor"]) * i / 13
                shift = (.15 if y > .3 else -.037) * (i / 13 - .75)
                hit, pt, _, _ = shell.ray_cast((side * 1.6, y + shift, z), (-side, 0, 0))
                if hit and abs(pt.x) > .79 * width:
                    edge.append((pt.x + side*.001, pt.y, pt.z))
            if len(edge) > 2:
                trim("door_seam", edge, .0045, mats["trim"])
        make_box("rocker", (.075, 1.86, .067),
                 loc=(side * width * .934, -.018, cfg["z_floor"]+.036),
                 mat=mats["trim"], bevel=.008, parent=root)

    # Individual windshield and sidelights. A common set of station lines
    # keeps the roof, seals, posts and glass edges coincident.
    z = cfg["roof_z"]
    belt = cfg["belt_z"] + .001
    front, rear = cfg["glass_stations"][0][0], cfg["glass_stations"][-1][0]
    aft = cfg["roof_rear_y"] - .24
    top_w = cfg["roof_stations"][1][1][1][0] + .025
    bottom_w = width * .87
    # y, top height, half-width of the roof, lateral surface material
    stations = [
        (front-.092, belt-.012, bottom_w-.055, "trim"),
        (front+.01, belt+.070, bottom_w-.054, "paint"),
        (-.39, z-.117, top_w+.028, "glass"),
        (-.29, z-.069, top_w, "glass"),
        (-.18, z-.045, top_w, "glass"),
        (.056, z-.037, top_w+.002, "glass"),
        (.16, z-.035, top_w, "trim"),
        (aft-.15, z-.046, top_w-.009, "glass"),
        (aft, z-.069, top_w-.014, "glass"),
        (aft+.095, z-.103, top_w-.018, "paint"),
        (rear-.14, belt+.128, bottom_w-.084, "paint"),
        (rear, belt+.018, bottom_w-.057, "paint"),
        (rear+.036, belt-.026, bottom_w-.049, "paint"),
    ]
    def panes(name, strips, mat):
        mesh = bpy.data.meshes.new(name)
        vertices, faces = [], []
        for first, second in strips:
            for i in range(len(first)-1):
                start = len(vertices)
                vertices.extend((first[i], first[i+1], second[i+1], second[i]))
                faces.append((start, start+1, start+2, start+3))
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0002)
        bm.to_mesh(mesh)
        bm.free()
        obj = link_obj(bpy.data.objects.new(name, mesh), root)
        assign_mat(obj, mat)
        set_smooth(obj)

    panels = {"glass": [], "paint": [], "trim": []}
    last = None
    for i, (y, high, w, material) in enumerate(stations):
        low = belt + .016*(y+.2)
        slope = .024 * max(0, 1-abs(y-.15))
        row = [(w*u, y, high+(.012+slope)*(1-u*u)) for u in [-1,-.88,-.55,0,.55,.88,1]]
        bottom = bottom_w - .014 * (y-.15)**2
        sides = {}
        for s in [-1,1]:
            sides[s] = [(s*(bottom*(1-u)+w*u+.014*math.sin(u*math.pi)),y,
                         (low-.064)*(1-u)+high*u) for u in [0,.3,.65,1]]
        if last:
            prev, edges = last
            # Top normals point up. The near and offside windows face out.
            panels["paint" if 4<=i<=9 else "glass"].append((prev,row))
            for s in [-1,1]:
                panels[material].append((edges[s],sides[s]) if s<0 else (sides[s],edges[s]))
        last = row, sides
    for mat, strips in panels.items():
        panes({"glass":"cabin_glass","paint":"roof_panel","trim":"window_posts"}[mat], strips, mats[mat])
    for s in [-1,1]:
        roof_edge = [(s*(w+.004),y,h) for y,h,w,_ in stations[1:-1]]
        sill = [(s*(bottom_w-.014*(y-.15)**2-.008), y, belt+.021+.016*(y+.2))
                for y,_,_,_ in stations]
        trim("upper_seal", roof_edge, .016, mats["trim"])
        trim("lower_seal", sill, .013, mats["chrome"])
        trim("windscreen_pillar", [(s*(bottom_w-.025), front-.067, belt-.012)] + roof_edge[:4],
             .032, mats["paint"])
        trim("rear_pillar", roof_edge[-4:], .042, mats["paint"])
    make_box("antenna_fin", (.038,.156,.064), loc=(0, aft-.28, z+.004),
             rot=(.14,0,0), mat=mats["trim"], bevel=.008, parent=root)



def build_car(preset_name, cfg, out_file):
    clear_scene()
    root = bpy.data.objects.new(f"car_{preset_name}", None)
    link_obj(root)

    mats = {
        "paint": make_mat("car_paint", cfg["paint"], roughness=0.17, metallic=0.52, coat=1.0, coat_rough=0.05),
        "glass": make_mat("car_glass", (0.045, 0.065, 0.088), roughness=0.05, metallic=0.18, coat=1.0, coat_rough=0.03, alpha=0.76),
        "trim": make_mat("car_trim", (0.055, 0.060, 0.068), roughness=0.45, metallic=0.18),
        "chrome": make_mat("car_chrome", (0.84, 0.87, 0.90), roughness=0.12, metallic=0.95),
        "headlight": make_mat("car_headlight", (1.0, 0.97, 0.88), roughness=0.08, metallic=0.1,
                              emission=(1.0, 0.95, 0.82), emission_strength=3.2),
        "taillight": make_mat("car_taillight", (0.85, 0.04, 0.03), roughness=0.12, metallic=0.1,
                              emission=(1.0, 0.08, 0.05), emission_strength=2.4),
        "interior": make_mat("car_interior", (0.09, 0.085, 0.088), roughness=0.82, metallic=0.04),
        "tire": make_mat("car_tire", (0.045, 0.047, 0.052), roughness=0.84, metallic=0.02),
        "rim": make_mat("car_rim", (0.72, 0.75, 0.79), roughness=0.18, metallic=0.92),
        "disc": make_mat("car_disc", (0.56, 0.58, 0.60), roughness=0.32, metallic=0.88),
        "caliper": make_mat("car_caliper", (0.76, 0.07, 0.06), roughness=0.28, metallic=0.35, coat=0.7),
    }

    coachwork(cfg, mats, root, preset_name)

    # Dark lower rocker skirts, front splitter, and sculpted rear diffuser
    L_front = cfg["front_y"]
    L_rear = cfg["rear_y"]
    hw = cfg["half_width"]
    z_floor = cfg["z_floor"]

    make_box("underbody_pan", (hw * 1.72, (L_rear - L_front) * 0.88, 0.08),
             loc=(0, (L_front + L_rear) * 0.5, z_floor + 0.02), mat=mats["trim"], parent=root)
    make_box("front_splitter", (hw * 1.66, 0.33, 0.064),
             loc=(0, L_front + 0.164, z_floor + 0.034), mat=mats["trim"], bevel=0.015, parent=root)
    make_box("rear_diffuser", (hw * 1.52, 0.36, 0.137),
             loc=(0, L_rear - 0.182, z_floor + 0.101), mat=mats["trim"], bevel=0.018, parent=root)
    for sx in (-0.38, -0.14, 0.14, 0.38):
        make_box(f"diffuser_fin_{sx:.2f}", (0.024, 0.20, 0.13),
                 loc=(sx, L_rear - 0.073, z_floor + 0.08), mat=mats["trim"], parent=root)

    # Recessed front grille + horizontal chrome slats + badge
    gy = L_front + 0.025
    gz = cfg["grille_z"]
    make_box("front_grille", (hw * 1.24, 0.12, cfg["grille_h"]),
             loc=(0, gy + 0.04, gz), mat=mats["trim"], bevel=0.02, parent=root)
    for k in range(3):
        slat_z = gz + (k - 1) * (cfg["grille_h"] * 0.26)
        make_box(f"grille_slat_{k}", (hw * 1.18, 0.035, 0.022),
                 loc=(0, gy - 0.015, slat_z), mat=mats["chrome"], bevel=0.005, parent=root)
    make_cyl("front_emblem", 0.055, 0.055, 0.025, segs=16,
             loc=(0, gy - 0.025, gz + cfg["grille_h"] * 0.48), rot=(math.pi / 2, 0, 0),
             mat=mats["chrome"], parent=root)

    # Dual sculpted LED headlights + DRL blades + lens housings
    hl_z = cfg["hl_z"]
    for side in (-1, 1):
        # A swept lens sits on the nose. Keep LED and surround materials
        # independent so the player's light controls work on every variant.
        def lens(name, start, end, thickness, height, lift, mat, y):
            rows = []
            for u, taper in [(0, .55), (.06,.9), (.54,1), (.93,.68), (1,.33)]:
                x = side * (start + (end - start)*u)
                z = hl_z + lift + u*.069
                depth = L_front + y + u*u*.15
                rows.append((x,[(depth,z-height*taper),(depth,z+height*taper),
                                 (depth+thickness,z+height*taper),(depth+thickness,z-height*taper)]))
            # The loft's station axis is local Y. Map it onto the lateral axis.
            o = make_loft(name, rows, mat, 1, root)
            o.scale.x = -1
            o.rotation_euler.z = -math.pi/2
        lens(f"hl_housing_{side}", hw*.42, hw*.936, .10, .071, -.016, mats["trim"], -.018)
        lens(f"hl_led_{side}", hw*.45, hw*.899, .027, .022, .011, mats["headlight"], -.027)
        lens(f"hl_strip_{side}", hw*.57, hw*.87, .024, .009, -.041, mats["headlight"], -.023)
        # Side intake vents below headlights
        make_box(f"front_vent_{side}", (0.186, 0.09, 0.117),
                 loc=(side * hw * 0.71, L_front + 0.026, z_floor + 0.16),
                 rot=(0, 0, side * 0.15), mat=mats["trim"], bevel=0.015, parent=root)

    # Full-width recessed LED taillight bar + outer tail clusters
    tl_z = cfg["tl_z"]
    make_box("tl_housing", (hw * 1.76, 0.10, 0.14),
             loc=(0, L_rear - 0.06, tl_z), mat=mats["trim"], bevel=0.018, parent=root)
    make_box("tl_bar", (hw * 1.66, 0.045, 0.055),
             loc=(0, L_rear - 0.012, tl_z), mat=mats["taillight"], bevel=0.008, parent=root)
    for side in (-1, 1):
        make_box(f"tl_cluster_{side}", (0.38, 0.065, 0.11),
                 loc=(side * hw * 0.68, L_rear - 0.022, tl_z),
                 rot=(0, 0, -side * 0.12), mat=mats["taillight"], bevel=0.012, parent=root)

    # Dual / Quad chrome exhaust pipes
    exhaust_xs = (-0.62, -0.46, 0.46, 0.62) if preset_name == "sport" else (-0.58, 0.58)
    for idx, ex in enumerate(exhaust_xs):
        make_cyl(f"exhaust_{idx}", 0.052, 0.052, 0.18, segs=14,
                 loc=(ex, L_rear - 0.02, z_floor + 0.075), rot=(math.pi / 2, 0, 0),
                 mat=mats["chrome"], parent=root)

    # Aerodynamic side mirrors & flush chrome door handles
    mir_y = cfg["mirror_y"]
    mir_z = cfg["belt_z"] + 0.05
    for side in (-1, 1):
        make_box(f"mirror_stalk_{side}", (0.14, 0.06, 0.045),
                 loc=(side * (hw * 0.96), mir_y, mir_z - 0.02),
                 rot=(0, 0, side * 0.25), mat=mats["trim"], bevel=0.008, parent=root)
        make_sphere(f"mirror_cap_{side}", 0.09, segs=14, rings=10,
                    loc=(side * (hw * 1.07), mir_y + 0.02, mir_z + 0.02),
                    scale=(1.05, 0.85, 0.62), mat=mats["paint"], parent=root)
        # Door handles
        for dy in (-0.15, 0.62):
            make_box(f"handle_{side}_{dy:.2f}", (0.032, 0.16, 0.032),
                     loc=(side * (hw * 0.995), dy, cfg["belt_z"] - 0.09),
                     mat=mats["chrome"], bevel=0.006, parent=root)

    # Visible sculpted interior (dash, infotainment screen, steering wheel, seats)
    dash_y = mir_y + 0.14
    make_box("interior_dash", (hw * 1.48, 0.44, 0.24),
             loc=(0, dash_y, cfg["belt_z"] - 0.08), mat=mats["interior"], bevel=0.03, parent=root)
    make_box("interior_console", (0.28, 1.30, 0.24),
             loc=(0, dash_y + 0.62, cfg["belt_z"] - 0.28), mat=mats["interior"], bevel=0.02, parent=root)
    # Steering wheel on left-hand drive side (in Blender, facing -Y, left side of driver is -X)
    make_cyl("steering_rim", 0.175, 0.175, 0.032, segs=18,
             loc=(-0.38, dash_y + 0.22, cfg["belt_z"] + 0.04),
             rot=(math.radians(68), 0, 0), mat=mats["trim"], parent=root)
    # Include the roof crown and the lowest optional coupe/fastback canopy.
    seat_top = min(cfg["roof_z"] - .082, {"sedan": 1.282, "suv": 1.494}.get(preset_name, 2.0))
    for sx in (-0.38, 0.38):
        make_box(f"seat_back_{sx:.2f}", (0.44, 0.16, 0.56),
                 loc=(sx, dash_y + 0.72, seat_top - 0.424),
                 rot=(-0.18, 0, 0), mat=mats["interior"], bevel=0.04, parent=root)
        make_box(f"seat_headrest_{sx:.2f}", (0.24, 0.11, 0.18),
                 loc=(sx, dash_y + 0.79, seat_top - 0.094),
                 rot=(-0.10, 0, 0), mat=mats["interior"], bevel=0.03, parent=root)

    # Preset-specific extras: GT carbon wing (sport) or brushed roof rails (SUV)
    if preset_name == "sport":
        make_box("gt_wing", (hw * 1.88, 0.28, 0.048),
                 loc=(0, L_rear - 0.24, cfg["tl_z"] + 0.32),
                 rot=(-0.09, 0, 0), mat=mats["trim"], bevel=0.012, parent=root)
        for sx in (-0.54, 0.54):
            make_box(f"gt_strut_{sx:.2f}", (0.042, 0.18, 0.26),
                     loc=(sx, L_rear - 0.26, cfg["tl_z"] + 0.18),
                     rot=(0.14, 0, 0), mat=mats["trim"], bevel=0.008, parent=root)
        for sx in (-hw * 0.94, hw * 0.94):
            make_box(f"gt_endplate_{sx:.2f}", (0.025, 0.32, 0.14),
                     loc=(sx, L_rear - 0.24, cfg["tl_z"] + 0.32),
                     mat=mats["paint"], bevel=0.006, parent=root)
    # 4 separate wheel assemblies (front at -y, rear at +y)
    wr = cfg["wheel_r"]
    ww = cfg["wheel_w"]
    wx = cfg["wheel_x"]
    fy = cfg["front_axle_y"]
    ry = cfg["rear_axle_y"]
    build_wheel_assembly("wheel_fl", wr, ww, (-wx, fy, wr), -1, mats, root)
    build_wheel_assembly("wheel_fr", wr, ww, (wx, fy, wr), 1, mats, root)
    build_wheel_assembly("wheel_rl", wr, ww, (-wx, ry, wr), -1, mats, root)
    build_wheel_assembly("wheel_rr", wr, ww, (wx, ry, wr), 1, mats, root)

    export_glb(out_file)
    print(f"Exported {out_file.name}: {out_file.stat().st_size:,} bytes")


def generate_all_cars():
    # --- SEDAN (Sleek Executive Fastback Sedan) ---
    sedan_cfg = {
        "paint": (0.74, 0.52, 0.16),
        "front_y": -2.26, "rear_y": 2.22,
        "half_width": 0.95, "z_floor": 0.22,
        "belt_z": 0.96, "roof_z": 1.44, "roof_rear_y": 1.02,
        "grille_z": 0.48, "grille_h": 0.25, "hl_z": 0.69, "tl_z": 0.85,
        "mirror_y": -0.58,
        "wheel_r": 0.34, "wheel_w": 0.25, "wheel_x": 0.82,
        "front_axle_y": -1.35, "rear_axle_y": 1.32,
        "body_stations": [
            (-2.26, car_section(0.72, 0.78, 0.66, 0.25, 0.58, 0.66)),
            (-2.12, car_section(0.84, 0.92, 0.80, 0.22, 0.72, 0.77)),
            (-1.72, car_section(0.88, 0.95, 0.85, 0.21, 0.83, 0.87)),
            (-1.35, car_section(0.88, 0.96, 0.87, 0.21, 0.87, 0.91)),
            (-0.92, car_section(0.89, 0.95, 0.88, 0.21, 0.92, 0.95)),
            (-0.30, car_section(0.90, 0.95, 0.88, 0.21, 0.95, 0.97)),
            (0.55,  car_section(0.90, 0.96, 0.88, 0.21, 0.96, 0.98)),
            (1.02,  car_section(0.90, 0.97, 0.88, 0.22, 0.98, 1.00)),
            (1.32,  car_section(0.89, 0.97, 0.87, 0.23, 0.99, 1.01)),
            (1.85,  car_section(0.85, 0.93, 0.82, 0.25, 0.96, 0.99)),
            (2.14,  car_section(0.78, 0.87, 0.76, 0.28, 0.92, 0.95)),
            (2.22,  car_section(0.68, 0.76, 0.66, 0.30, 0.82, 0.86)),
        ],
        "glass_stations": [
            (-0.88, car_section(0.80, 0.81, 0.70, 0.90, 0.94, 0.96)),
            (-0.46, car_section(0.82, 0.82, 0.66, 0.93, 1.06, 1.36)),
            (0.05,  car_section(0.83, 0.82, 0.65, 0.94, 1.12, 1.42)),
            (0.78,  car_section(0.82, 0.81, 0.63, 0.95, 1.10, 1.39)),
            (1.48,  car_section(0.78, 0.77, 0.64, 0.96, 1.02, 1.06)),
        ],
        "roof_stations": [
            (-0.42, car_section(0.62, 0.63, 0.58, 1.34, 1.37, 1.39)),
            (0.05,  car_section(0.64, 0.65, 0.59, 1.40, 1.43, 1.45)),
            (0.76,  car_section(0.62, 0.63, 0.56, 1.38, 1.40, 1.42)),
            (1.06,  car_section(0.58, 0.59, 0.52, 1.28, 1.30, 1.32)),
        ],
    }
    build_car("sedan", sedan_cfg, OUT_DIR / "car-sedan.glb")

    # --- SUV (Modern Urban Luxury Crossover SUV) ---
    suv_cfg = {
        "paint": (0.60, 0.66, 0.73),
        "front_y": -2.30, "rear_y": 2.26,
        "half_width": 1.01, "z_floor": 0.28,
        "belt_z": 1.10, "roof_z": 1.72, "roof_rear_y": 1.68,
        "grille_z": 0.60, "grille_h": 0.34, "hl_z": 0.84, "tl_z": 0.98,
        "mirror_y": -0.62,
        "wheel_r": 0.38, "wheel_w": 0.27, "wheel_x": 0.87,
        "front_axle_y": -1.38, "rear_axle_y": 1.36,
        "body_stations": [
            (-2.30, car_section(0.78, 0.86, 0.76, 0.31, 0.74, 0.86)),
            (-2.14, car_section(0.90, 0.98, 0.89, 0.28, 0.88, 0.96)),
            (-1.75, car_section(0.94, 1.01, 0.93, 0.27, 0.98, 1.03)),
            (-1.38, car_section(0.94, 1.02, 0.94, 0.27, 1.01, 1.06)),
            (-0.90, car_section(0.95, 1.01, 0.95, 0.27, 1.06, 1.10)),
            (0.00,  car_section(0.96, 1.01, 0.95, 0.27, 1.09, 1.12)),
            (1.00,  car_section(0.96, 1.02, 0.95, 0.28, 1.10, 1.13)),
            (1.36,  car_section(0.95, 1.02, 0.94, 0.28, 1.10, 1.13)),
            (1.94,  car_section(0.92, 0.99, 0.91, 0.30, 1.08, 1.11)),
            (2.18,  car_section(0.86, 0.94, 0.86, 0.33, 1.04, 1.08)),
            (2.26,  car_section(0.74, 0.84, 0.76, 0.36, 0.96, 1.00)),
        ],
        "glass_stations": [
            (-0.92, car_section(0.86, 0.87, 0.76, 1.04, 1.08, 1.12)),
            (-0.48, car_section(0.88, 0.88, 0.74, 1.07, 1.28, 1.65)),
            (0.45,  car_section(0.89, 0.88, 0.74, 1.08, 1.32, 1.70)),
            (1.58,  car_section(0.88, 0.86, 0.71, 1.08, 1.30, 1.65)),
            (2.04,  car_section(0.82, 0.81, 0.70, 1.06, 1.12, 1.18)),
        ],
        "roof_stations": [
            (-0.44, car_section(0.71, 0.72, 0.66, 1.63, 1.66, 1.69)),
            (0.45,  car_section(0.73, 0.74, 0.68, 1.68, 1.71, 1.73)),
            (1.58,  car_section(0.70, 0.71, 0.64, 1.64, 1.67, 1.69)),
            (1.78,  car_section(0.66, 0.67, 0.60, 1.56, 1.59, 1.61)),
        ],
    }
    build_car("suv", suv_cfg, OUT_DIR / "car-suv.glb")

    # --- SPORT (Low-Slung Widebody GT Coupe) ---
    sport_cfg = {
        "paint": (0.72, 0.08, 0.07),
        "front_y": -2.30, "rear_y": 2.24,
        "half_width": 1.00, "z_floor": 0.16,
        "belt_z": 0.86, "roof_z": 1.26, "roof_rear_y": 0.92,
        "grille_z": 0.37, "grille_h": 0.21, "hl_z": 0.59, "tl_z": 0.77,
        "mirror_y": -0.52,
        "wheel_r": 0.34, "wheel_w": 0.28, "wheel_x": 0.86,
        "front_axle_y": -1.36, "rear_axle_y": 1.30,
        "body_stations": [
            (-2.30, car_section(0.74, 0.82, 0.68, 0.18, 0.46, 0.54)),
            (-2.12, car_section(0.88, 0.96, 0.82, 0.16, 0.62, 0.68)),
            (-1.72, car_section(0.92, 1.00, 0.88, 0.15, 0.74, 0.78)),
            (-1.36, car_section(0.92, 1.01, 0.89, 0.15, 0.78, 0.82)),
            (-0.88, car_section(0.93, 0.99, 0.90, 0.15, 0.82, 0.85)),
            (-0.20, car_section(0.93, 0.98, 0.89, 0.15, 0.84, 0.86)),
            (0.65,  car_section(0.95, 1.02, 0.92, 0.16, 0.88, 0.90)),
            (1.04,  car_section(0.96, 1.04, 0.93, 0.16, 0.91, 0.93)),
            (1.30,  car_section(0.95, 1.04, 0.92, 0.17, 0.92, 0.94)),
            (1.86,  car_section(0.90, 0.98, 0.86, 0.19, 0.89, 0.92)),
            (2.14,  car_section(0.84, 0.92, 0.80, 0.22, 0.85, 0.88)),
            (2.24,  car_section(0.72, 0.80, 0.68, 0.24, 0.76, 0.80)),
        ],
        "glass_stations": [
            (-0.84, car_section(0.82, 0.82, 0.68, 0.81, 0.85, 0.87)),
            (-0.34, car_section(0.83, 0.82, 0.62, 0.83, 0.96, 1.21)),
            (0.18,  car_section(0.83, 0.81, 0.60, 0.84, 1.00, 1.24)),
            (0.78,  car_section(0.81, 0.79, 0.58, 0.85, 0.98, 1.19)),
            (1.56,  car_section(0.76, 0.75, 0.60, 0.87, 0.91, 0.94)),
        ],
        "roof_stations": [
            (-0.30, car_section(0.58, 0.59, 0.52, 1.19, 1.22, 1.24)),
            (0.18,  car_section(0.60, 0.61, 0.54, 1.22, 1.25, 1.27)),
            (0.76,  car_section(0.56, 0.57, 0.50, 1.17, 1.20, 1.22)),
            (1.04,  car_section(0.52, 0.53, 0.46, 1.08, 1.10, 1.12)),
        ],
    }
    build_car("sport", sport_cfg, OUT_DIR / "car-sport.glb")


# =============================================================================
# 2. SCULPTED ARTICULATED CHARACTERS (Matching Vle IK pivots)
# =============================================================================

def join_into_single_mesh(objs, name, parent):
    """Apply modifiers and join a list of objects into one clean mesh centered at origin."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.convert(target='MESH')
    if len(objs) > 1:
        bpy.ops.object.join()
    merged = bpy.context.active_object
    merged.name = name
    # Keep object origin at (0, 0, 0) so each limb pivots around its exact joint!
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    set_smooth(merged)
    merged.parent = parent
    return merged


def build_character(idx, style, out_file):
    """
    Build articulated character with exact Vle pivot conventions:
      - torso: origin at pelvis (0, 0, 0), extends upward to neck (+Z ~ 0.60m), shoulders at Z=0.482
      - head: origin at head center (attached at torso +0.716), facing -Y (Three.js +Z)
      - armL / armR: origin at shoulder joint, extends downward along -Z (-0.285)
      - forearmL / forearmR: origin at elbow joint, extends downward along -Z (-0.27)
      - thighL / thighR: origin at hip joint, extends downward along -Z (-0.415)
      - shinL / shinR: origin at knee joint, extends downward along -Z (-0.415)
      - footL / footR: origin at ankle joint, sole down to -0.055, toe toward -Y
    """
    clear_scene()
    root = bpy.data.objects.new(f"char_{idx}", None)
    link_obj(root)

    skin = make_mat("skin", style["skin"], roughness=0.58, metallic=0.0)
    hair = make_mat("hair", style["hair"], roughness=0.72, metallic=0.04)
    top = make_mat("top", style["top"], roughness=0.78, metallic=0.03)
    accent = make_mat("accent", style["accent"], roughness=0.62, metallic=0.08)
    pants = make_mat("pants", style["pants"], roughness=0.84, metallic=0.02)
    shoe = make_mat("shoe", style["shoe"], roughness=0.56, metallic=0.05)
    sole = make_mat("sole", (0.88, 0.89, 0.91), roughness=0.68, metallic=0.02)
    eye_w = make_mat("eye_white", (0.92, 0.92, 0.90), roughness=0.2, metallic=0.0)
    eye_d = make_mat("eye_dark", (0.06, 0.05, 0.05), roughness=0.15, metallic=0.05)

    # --- TORSO (sculpted organic jacket/hoodie/coat lofted around Z) ---
    torso_parts = []
    # Lofted pelvis -> waist -> chest -> shoulders -> neck
    def body_ring(z, rx, ry, y_off=0.0):
        pts = []
        for k in range(16):
            a = k * (2.0 * math.pi / 16.0)
            # Subtle organic chest/back shaping
            x = math.cos(a) * rx
            y = math.sin(a) * ry + y_off
            pts.append((x, y, z))
        return pts

    bm = bmesh.new()
    z_rings_spec = [
        (-0.07, 0.145, 0.105, 0.005),
        (0.02,  0.158, 0.112, 0.002),
        (0.14,  0.150, 0.106, 0.000),
        (0.30,  0.172, 0.116, -0.004),
        (0.44,  0.196, 0.118, -0.004),
        (0.52,  0.175, 0.102, 0.000),
        (0.57,  0.082, 0.078, 0.002),
    ]
    b_rings = []
    for z, rx, ry, yo in z_rings_spec:
        b_rings.append([bm.verts.new(p) for p in body_ring(z, rx, ry, yo)])
    n = len(b_rings[0])
    for i in range(len(b_rings) - 1):
        r0, r1 = b_rings[i], b_rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm.faces.new(list(reversed(b_rings[0])))
    bm.faces.new(b_rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tmesh = bpy.data.meshes.new("torso_shell")
    bm.to_mesh(tmesh)
    bm.free()
    t_obj = bpy.data.objects.new("torso_shell", tmesh)
    assign_mat(t_obj, top)
    add_subsurf(t_obj, levels=1)
    set_smooth(t_obj)
    torso_parts.append(link_obj(t_obj))

    # Neck
    torso_parts.append(make_cyl("neck", 0.056, 0.050, 0.12, segs=14, loc=(0, 0, 0.61), mat=skin))
    # Collar / Lapel / Hoodie / Waist hem details
    torso_parts.append(make_cyl("collar", 0.086, 0.076, 0.068, segs=16, loc=(0, 0.004, 0.565), scale=(1.1, 0.96, 1.0), mat=accent))
    torso_parts.append(make_cyl("hem_band", 0.160, 0.162, 0.055, segs=16, loc=(0, 0.002, 0.03), scale=(1.0, 0.72, 1.0), mat=accent))
    # Front zipper / placket
    torso_parts.append(make_box("zipper", (0.024, 0.025, 0.48), loc=(0, -0.112, 0.28), mat=accent, bevel=0.005))
    if style.get("hood"):
        torso_parts.append(make_sphere("hood_drape", 0.12, segs=14, rings=10, loc=(0, 0.095, 0.52), scale=(1.15, 0.82, 0.68), mat=top))
    if style.get("backpack"):
        torso_parts.append(make_box("backpack", (0.25, 0.12, 0.34), loc=(0, 0.155, 0.30), mat=accent, bevel=0.035))
        for sx in (-0.11, 0.11):
            torso_parts.append(make_box(f"strap_{sx}", (0.036, 0.03, 0.38), loc=(sx, -0.108, 0.33), mat=accent, bevel=0.006))
    if style.get("belt"):
        torso_parts.append(make_cyl("belt", 0.162, 0.162, 0.042, segs=16, loc=(0, 0, 0.14), scale=(1.0, 0.74, 1.0), mat=accent))
    # Rounded shoulder caps integrated on torso for zero gap
    for sx in (-0.185, 0.185):
        torso_parts.append(make_sphere(f"shoulder_cap_{sx}", 0.072, segs=14, rings=10, loc=(sx, 0, 0.475), scale=(1.05, 0.96, 0.95), mat=top))
    join_into_single_mesh(torso_parts, "torso", root)

    # --- HEAD (sculpted cranium + jaw + ears + nose + styled hair + optional cap) ---
    head_parts = []
    head_parts.append(make_sphere("cranium", 0.102, segs=18, rings=14, loc=(0, 0.004, 0.014), scale=(0.86, 0.96, 1.08), mat=skin))
    head_parts.append(make_sphere("jaw", 0.078, segs=14, rings=10, loc=(0, -0.018, -0.045), scale=(0.82, 0.92, 0.90), mat=skin))
    head_parts.append(make_sphere("nose", 0.018, segs=10, rings=8, loc=(0, -0.095, -0.012), scale=(0.78, 1.15, 1.25), mat=skin))
    for sx in (-0.084, 0.084):
        head_parts.append(make_sphere(f"ear_{sx}", 0.022, segs=10, rings=8, loc=(sx, 0.006, -0.010), scale=(0.55, 0.82, 1.25), mat=skin))
        head_parts.append(make_sphere(f"eye_w_{sx}", 0.013, segs=8, rings=6, loc=(sx * 0.40, -0.086, 0.008), scale=(1.15, 0.55, 0.72), mat=eye_w))
        head_parts.append(make_sphere(f"eye_p_{sx}", 0.007, segs=8, rings=6, loc=(sx * 0.40, -0.092, 0.008), scale=(1.0, 0.5, 1.0), mat=eye_d))
        head_parts.append(make_box(f"brow_{sx}", (0.028, 0.010, 0.006), loc=(sx * 0.42, -0.089, 0.027), mat=hair))
    # Sculpted hair volume (layered back, top, and bangs)
    head_parts.append(make_sphere("hair_top", 0.108, segs=18, rings=14, loc=(0, 0.016, 0.036), scale=(0.91, 1.00, 0.94), mat=hair))
    head_parts.append(make_sphere("hair_back", 0.096, segs=14, rings=10, loc=(0, 0.046, -0.016), scale=(0.90, 0.72, 0.92), mat=hair))
    head_parts.append(make_sphere("hair_bangs", 0.072, segs=12, rings=8, loc=(0.01, -0.042, 0.068), scale=(1.16, 0.76, 0.52), mat=hair))
    if style.get("cap"):
        head_parts.append(make_sphere("cap_dome", 0.112, segs=16, rings=10, loc=(0, 0.008, 0.055), scale=(0.92, 1.02, 0.68), mat=accent))
        head_parts.append(make_box("cap_brim", (0.155, 0.115, 0.014), loc=(0, -0.098, 0.048), rot=(0.12, 0, 0), mat=accent, bevel=0.006))
    if style.get("ponytail"):
        head_parts.append(make_sphere("ponytail", 0.055, segs=12, rings=10, loc=(0, 0.112, 0.015), scale=(0.82, 1.15, 1.35), mat=hair))
    join_into_single_mesh(head_parts, "head", root)

    # --- ARMS (left & right) ---
    sleeve_len = style.get("sleeve", 0.25)
    for tag in ("L", "R"):
        ua_parts = [
            make_sphere(f"ua_top_{tag}", 0.058, segs=14, rings=10, loc=(0, 0, -0.005), mat=top),
            make_cyl(f"ua_arm_{tag}", 0.042, 0.052, 0.285, segs=14, loc=(0, 0, -0.142), mat=skin),
            make_cyl(f"ua_slv_{tag}", 0.052, 0.062, sleeve_len, segs=14, loc=(0, 0, -sleeve_len * 0.5), mat=top),
        ]
        join_into_single_mesh(ua_parts, f"arm{tag}", root)

        fa_mat = top if style.get("long_sleeve") else skin
        fa_parts = [
            make_sphere(f"elb_{tag}", 0.044, segs=12, rings=8, loc=(0, 0, 0.0), mat=fa_mat),
            make_cyl(f"fa_tube_{tag}", 0.032, 0.043, 0.23, segs=14, loc=(0, 0, -0.115), mat=fa_mat),
            make_sphere(f"hand_{tag}", 0.038, segs=12, rings=8, loc=(0, -0.008, -0.255), scale=(0.82, 0.72, 1.32), mat=skin),
        ]
        if style.get("long_sleeve"):
            fa_parts.append(make_cyl(f"cuff_{tag}", 0.038, 0.040, 0.035, segs=12, loc=(0, 0, -0.21), mat=accent))
        join_into_single_mesh(fa_parts, f"forearm{tag}", root)

    # --- LEGS & FEET ---
    for tag in ("L", "R"):
        th_parts = [
            make_sphere(f"hip_j_{tag}", 0.080, segs=14, rings=10, loc=(0, 0, 0.0), mat=pants),
            make_cyl(f"thigh_t_{tag}", 0.058, 0.082, 0.42, segs=14, loc=(0, 0, -0.21), scale=(0.96, 1.05, 1.0), mat=pants),
        ]
        join_into_single_mesh(th_parts, f"thigh{tag}", root)

        sh_parts = [
            make_sphere(f"knee_j_{tag}", 0.058, segs=12, rings=8, loc=(0, 0, 0.0), mat=pants),
            make_cyl(f"shin_t_{tag}", 0.044, 0.058, 0.42, segs=14, loc=(0, 0, -0.21), mat=pants),
        ]
        join_into_single_mesh(sh_parts, f"shin{tag}", root)

        ft_parts = [
            make_box(f"shoe_sole_{tag}", (0.096, 0.255, 0.026), loc=(0, -0.048, -0.042), mat=sole, bevel=0.008),
            make_box(f"shoe_upper_{tag}", (0.090, 0.235, 0.056), loc=(0, -0.042, -0.008), mat=shoe, bevel=0.022),
            make_sphere(f"shoe_toe_{tag}", 0.045, segs=12, rings=8, loc=(0, -0.135, -0.016), scale=(1.0, 1.15, 0.68), mat=shoe),
        ]
        join_into_single_mesh(ft_parts, f"foot{tag}", root)

    export_glb(out_file)
    print(f"Exported {out_file.name}: {out_file.stat().st_size:,} bytes")


def generate_all_characters():
    styles = [
        # 0: Urban navy tech bomber jacket + charcoal trousers + white-sole sneakers
        {
            "skin": (0.85, 0.69, 0.56), "hair": (0.09, 0.08, 0.08),
            "top": (0.13, 0.22, 0.34), "accent": (0.08, 0.11, 0.16),
            "pants": (0.14, 0.16, 0.19), "shoe": (0.18, 0.20, 0.24),
            "long_sleeve": True, "sleeve": 0.28, "belt": True,
        },
        # 1: Streetwear sand/camel hoodie + dark cargo pants + cap
        {
            "skin": (0.88, 0.72, 0.59), "hair": (0.12, 0.09, 0.07),
            "top": (0.62, 0.51, 0.38), "accent": (0.16, 0.18, 0.22),
            "pants": (0.16, 0.18, 0.17), "shoe": (0.78, 0.76, 0.72),
            "long_sleeve": True, "sleeve": 0.28, "hood": True, "cap": True,
        },
        # 2: Commuter olive-khaki coat + backpack + dark denim
        {
            "skin": (0.84, 0.67, 0.55), "hair": (0.10, 0.08, 0.07),
            "top": (0.31, 0.39, 0.33), "accent": (0.20, 0.15, 0.12),
            "pants": (0.15, 0.19, 0.28), "shoe": (0.24, 0.17, 0.13),
            "long_sleeve": True, "sleeve": 0.28, "backpack": True,
        },
        # 3: Athletic burgundy track jacket + slate joggers + ponytail
        {
            "skin": (0.87, 0.71, 0.58), "hair": (0.14, 0.10, 0.08),
            "top": (0.50, 0.15, 0.18), "accent": (0.86, 0.85, 0.82),
            "pants": (0.20, 0.22, 0.25), "shoe": (0.16, 0.17, 0.20),
            "long_sleeve": True, "sleeve": 0.27, "ponytail": True,
        },
    ]
    for i, st in enumerate(styles):
        build_character(i, st, OUT_DIR / f"char-{i}.glb")


# =============================================================================
# 3. STREET FURNITURE PROPS PACK (street-props.glb)
# =============================================================================

def generate_street_props():
    clear_scene()
    root = bpy.data.objects.new("street_props", None)
    link_obj(root)

    steel = make_mat("prop_steel", (0.22, 0.24, 0.27), roughness=0.32, metallic=0.82)
    chrome = make_mat("prop_chrome", (0.78, 0.81, 0.85), roughness=0.16, metallic=0.92)
    wood = make_mat("prop_wood", (0.46, 0.27, 0.14), roughness=0.72, metallic=0.02)
    stone = make_mat("prop_stone", (0.64, 0.63, 0.60), roughness=0.84, metallic=0.02)
    foliage = make_mat("prop_foliage", (0.15, 0.32, 0.14), roughness=0.78, metallic=0.0)
    foliage2 = make_mat("prop_foliage2", (0.22, 0.40, 0.16), roughness=0.76, metallic=0.0)
    bike_blue = make_mat("prop_bike_blue", (0.08, 0.48, 0.84), roughness=0.25, metallic=0.45, coat=0.8)
    rubber = make_mat("prop_rubber", (0.06, 0.065, 0.07), roughness=0.85, metallic=0.02)
    glass = make_mat("prop_glass", (0.18, 0.28, 0.34), roughness=0.08, metallic=0.12, coat=1.0, alpha=0.45)
    lamp_glow = make_mat("prop_lamp_glow", (1.0, 0.92, 0.74), roughness=0.15, metallic=0.0,
                         emission=(1.0, 0.88, 0.62), emission_strength=4.5)
    ad_glow = make_mat("prop_ad_glow", (0.92, 0.95, 1.0), roughness=0.18, metallic=0.0,
                       emission=(0.86, 0.92, 1.0), emission_strength=1.8)
    reflector = make_mat("prop_reflector", (0.95, 0.65, 0.12), roughness=0.2, metallic=0.2,
                         emission=(1.0, 0.62, 0.08), emission_strength=1.6)

    # 1. Modern Hefei LED Street Lamp (7.2m tall, cantilevered arm + glowing LED panel)
    lamp_parts = [
        make_cyl("l_base", 0.17, 0.14, 0.55, segs=12, loc=(0, 0, 0.275), mat=steel),
        make_cyl("l_pole", 0.105, 0.068, 6.8, segs=12, loc=(0, 0, 3.65), mat=steel),
        make_box("l_arm", (0.08, 1.65, 0.08), loc=(0, -0.78, 7.02), rot=(0.08, 0, 0), mat=steel, bevel=0.015),
        make_box("l_head", (0.34, 0.72, 0.11), loc=(0, -1.52, 7.06), mat=steel, bevel=0.02),
        make_box("l_led", (0.28, 0.58, 0.03), loc=(0, -1.52, 7.00), mat=lamp_glow),
    ]
    join_into_single_mesh(lamp_parts, "prop_lamp", root)

    # 2. Modern Slatted Hardwood & Cast-Iron Plaza Bench (1.8m wide)
    bench_parts = []
    for sx in (-0.72, 0.72):
        bench_parts.append(make_box(f"b_leg_{sx}", (0.07, 0.48, 0.44), loc=(sx, 0, 0.22), mat=steel, bevel=0.01))
        bench_parts.append(make_box(f"b_arm_{sx}", (0.06, 0.44, 0.18), loc=(sx, 0.04, 0.52), mat=steel, bevel=0.01))
    for k in range(4):
        bench_parts.append(make_box(f"b_seat_{k}", (1.76, 0.095, 0.038), loc=(0, -0.18 + k * 0.115, 0.45), mat=wood, bevel=0.006))
    for k in range(3):
        bench_parts.append(make_box(f"b_back_{k}", (1.76, 0.038, 0.095), loc=(0, 0.22 + k * 0.02, 0.56 + k * 0.12), rot=(0.16, 0, 0), mat=wood, bevel=0.006))
    join_into_single_mesh(bench_parts, "prop_bench", root)

    # 3. Architectural Stone Planter with Layered Ornamental Shrubs
    planter_parts = [
        make_box("pl_box", (1.42, 1.42, 0.56), loc=(0, 0, 0.28), mat=stone, bevel=0.03),
        make_box("pl_rim", (1.50, 1.50, 0.08), loc=(0, 0, 0.56), mat=stone, bevel=0.02),
        make_box("pl_soil", (1.28, 1.28, 0.06), loc=(0, 0, 0.54), mat=rubber),
    ]
    shrub_offsets = [
        (0, 0, 0.82, 0.46, foliage),
        (-0.34, 0.22, 0.74, 0.34, foliage2),
        (0.32, -0.20, 0.76, 0.36, foliage2),
        (-0.26, -0.28, 0.72, 0.32, foliage),
        (0.28, 0.26, 0.72, 0.30, foliage),
    ]
    for k, (sx, sy, sz, sr, sm) in enumerate(shrub_offsets):
        planter_parts.append(make_sphere(f"pl_sh_{k}", sr, segs=12, rings=8, loc=(sx, sy, sz), scale=(1.05, 1.0, 0.76), mat=sm))
    join_into_single_mesh(planter_parts, "prop_planter", root)

    # 4. Sleek Stainless Sidewalk Bollard with Reflective Band
    bollard_parts = [
        make_cyl("bol_body", 0.072, 0.072, 0.78, segs=14, loc=(0, 0, 0.39), mat=chrome),
        make_sphere("bol_cap", 0.072, segs=14, rings=8, loc=(0, 0, 0.78), scale=(1, 1, 0.45), mat=chrome),
        make_cyl("bol_band", 0.075, 0.075, 0.06, segs=14, loc=(0, 0, 0.66), mat=reflector),
    ]
    join_into_single_mesh(bollard_parts, "prop_bollard", root)

    # 5. Modern Dual-Stream Urban Recycling Bin
    bin_parts = [
        make_box("bin_body", (0.78, 0.42, 0.96), loc=(0, 0, 0.48), mat=steel, bevel=0.025),
        make_box("bin_top", (0.84, 0.46, 0.06), loc=(0, 0, 1.00), mat=chrome, bevel=0.015),
        make_box("bin_left", (0.32, 0.03, 0.68), loc=(-0.19, -0.21, 0.48), mat=bike_blue, bevel=0.008),
        make_box("bin_right", (0.32, 0.03, 0.68), loc=(0.19, -0.21, 0.48), mat=foliage2, bevel=0.008),
    ]
    join_into_single_mesh(bin_parts, "prop_trash", root)

    # 6. Parked Shared Bicycle (HelloBike-inspired blue frame)
    bike_parts = []
    for wy in (-0.54, 0.54):
        bike_parts.append(make_cyl(f"bk_w_{wy}", 0.30, 0.30, 0.045, segs=18, loc=(0, wy, 0.30), rot=(0, math.pi / 2, 0), mat=rubber))
        bike_parts.append(make_cyl(f"bk_r_{wy}", 0.24, 0.24, 0.052, segs=14, loc=(0, wy, 0.30), rot=(0, math.pi / 2, 0), mat=chrome))
    bike_parts.append(make_cyl("bk_frame1", 0.022, 0.022, 0.84, segs=8, loc=(0, 0.0, 0.48), rot=(math.radians(78), 0, 0), mat=bike_blue))
    bike_parts.append(make_cyl("bk_seatpost", 0.02, 0.02, 0.52, segs=8, loc=(0, 0.22, 0.62), rot=(math.radians(16), 0, 0), mat=bike_blue))
    bike_parts.append(make_cyl("bk_fork", 0.02, 0.02, 0.66, segs=8, loc=(0, -0.44, 0.62), rot=(math.radians(-18), 0, 0), mat=bike_blue))
    bike_parts.append(make_cyl("bk_bar", 0.016, 0.016, 0.52, segs=8, loc=(0, -0.35, 0.94), rot=(0, math.pi / 2, 0), mat=steel))
    bike_parts.append(make_box("bk_basket", (0.28, 0.24, 0.20), loc=(0, -0.50, 0.80), mat=steel, bevel=0.015))
    bike_parts.append(make_box("bk_saddle", (0.14, 0.24, 0.055), loc=(0, 0.28, 0.88), mat=rubber, bevel=0.018))
    join_into_single_mesh(bike_parts, "prop_bike", root)

    # 7. Modern Bus Stop Shelter (glass, curved steel canopy, glowing ad lightbox, bench)
    shelter_parts = [
        make_box("sh_roof", (4.8, 1.55, 0.11), loc=(0, 0, 2.68), rot=(0.05, 0, 0), mat=steel, bevel=0.02),
        make_box("sh_back_glass", (3.2, 0.04, 2.25), loc=(-0.55, 0.64, 1.48), mat=glass),
        make_box("sh_ad_frame", (1.25, 0.18, 2.20), loc=(1.65, 0.60, 1.46), mat=steel, bevel=0.02),
        make_box("sh_ad_light", (1.06, 0.20, 1.82), loc=(1.65, 0.60, 1.48), mat=ad_glow),
        make_box("sh_bench", (2.5, 0.38, 0.06), loc=(-0.55, 0.36, 0.48), mat=wood, bevel=0.01),
    ]
    for sx in (-2.15, -0.55, 1.05, 2.28):
        shelter_parts.append(make_cyl(f"sh_post_{sx}", 0.055, 0.055, 2.66, segs=10, loc=(sx, 0.62, 1.33), mat=steel))
    join_into_single_mesh(shelter_parts, "prop_shelter", root)

    out_file = OUT_DIR / "street-props.glb"
    export_glb(out_file)
    print(f"Exported {out_file.name}: {out_file.stat().st_size:,} bytes")


if __name__ == "__main__":
    generate_all_cars()
    if "--cars-only" not in sys.argv:
        generate_all_characters()
        generate_street_props()
