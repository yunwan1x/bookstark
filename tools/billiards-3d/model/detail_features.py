"""Author the closer-view eye surfaces and individual hair strands."""

import math
import random

from mathutils import Vector


def make_eyes(settings, convert, make_mesh, material, bind, linear, fit_offset):
    """Build the sclera, iris and pupil as continuous curved surfaces."""
    depth = settings["depth"]
    iris_radius = settings["iris_radius"]
    pupil_radius = settings["pupil_radius"]
    radius_x, radius_y = .164, .129
    iris_angle = math.asin(iris_radius / radius_x)
    pupil_angle = math.asin(pupil_radius / radius_x)
    divisions = 80
    levels = set(math.pi * index / 48 for index in range(1, 48))
    levels.update((pupil_angle * .95, pupil_angle, pupil_angle * 1.08,
                   iris_angle * .9, iris_angle * .965, iris_angle, iris_angle * 1.03))
    angles = [0, *sorted(levels), math.pi]

    eye_mat = material("Curved cornea and pigmented iris", (.7, .63, .55), .39)
    nodes = eye_mat.node_tree
    shader = nodes.nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = .38
    shader.inputs["Coat Weight"].default_value = .38
    shader.inputs["Coat Roughness"].default_value = .15
    shader.inputs["Coat IOR"].default_value = 1.376
    color = nodes.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Eye pigmentation"
    nodes.links.new(color.outputs["Color"], shader.inputs["Base Color"])

    def smooth(low, high, value):
        t = max(0.0, min(1.0, (value - low) / (high - low)))
        return t * t * (3 - 2 * t)

    def pigmentation(latitude, longitude):
        within = latitude / iris_angle
        vein = .015 * max(0, math.sin(23 * longitude + 11 * latitude)) ** 9
        corner = smooth(.62, 1.4, latitude)
        sclera = (.86, .817 - vein - .046 * corner, .761 - vein - .047 * corner)
        if latitude > iris_angle * 1.04:
            return sclera
        pigment = (.038 * math.sin(37 * longitude + within * 4)
                   + .024 * math.cos(61 * longitude - within * 12)
                   + .017 * math.sin(23 * longitude + within * 17))
        ring = 1 - .70 * smooth(.84, 1.0, within)
        hazel = ((.39 + pigment) * ring, (.24 + pigment * .69) * ring,
                 (.137 + pigment * .45) * ring)
        opening = smooth(.96, 1.08, latitude / pupil_angle)
        iris_color = tuple(.017 * (1 - opening) + col * opening for col in hazel)
        seam = smooth(.967, 1.045, within)
        return tuple(a + (b - a) * seam for a, b in zip(iris_color, sclera))

    for side in (-1, 1):
        globe_shift = fit_offset(convert(Vector((side * .276, 5.793, 1.216))))
        vertices = []
        colors = []
        faces = []
        for row, latitude in enumerate(angles):
            radial = math.sin(latitude)
            # The shallow front bulge carries the coat highlight through the
            # iris instead of using a separate opaque ball for the pupil.
            bulge = .012 * (1 - smooth(0, iris_angle * 1.10, latitude))
            for sector in range(divisions):
                longitude = math.tau * sector / divisions
                point = Vector((side * .276 + radial * radius_x * math.cos(longitude),
                                5.792 + radial * radius_y * math.sin(longitude),
                                1.093 + depth * math.cos(latitude) + bulge))
                vertices.append(convert(point) + globe_shift)
                colors.append(pigmentation(latitude, longitude))
                if row:
                    at = row * divisions + sector
                    next_at = row * divisions + (sector + 1) % divisions
                    faces.append((at - divisions, at, next_at, next_at - divisions))
        obj = make_mesh("Layered left eye" if side == 1 else "Layered right eye",
                        vertices, faces, [eye_mat])
        palette = obj.data.color_attributes.new(name="Eye pigmentation", type="FLOAT_COLOR", domain="POINT")
        for index, color in enumerate(colors):
            palette.data[index].color = (*(linear(v) for v in color), 1)
        bind(obj, [{"head": 1}] * len(vertices))


def make_groom(settings, surface_at, convert, make_mesh, material, bind, linear):
    """Follow the curved scalp with tapered, lightweight strand geometry."""
    rng = random.Random(settings["seed"])
    vertices, faces, colors = [], [], []
    material_hair = material("Fine directional hair strands", (.094, .061, .048), .53)
    shader = material_hair.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = .34
    node = material_hair.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "Strand color"
    material_hair.node_tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])

    def strand(path, radii, color):
        start = len(vertices)
        for index, center in enumerate(path):
            tangent = path[min(index + 1, len(path) - 1)] - path[max(0, index - 1)]
            radial = center - Vector((0, 5.82, .32))
            axis = tangent.cross(radial).normalized()
            if axis.length_squared < .01:
                axis = Vector((1, 0, 0))
            second = tangent.normalized().cross(axis).normalized()
            for sector in range(4):
                angle = sector * math.tau / 4
                offset = (axis * math.cos(angle) + second * math.sin(angle)) * radii[index]
                vertices.append(convert(center + offset))
                colors.append(color)
                if index:
                    at = start + index * 4 + sector
                    after = start + index * 4 + (sector + 1) % 4
                    faces.append((at - 4, at, after, after - 4))

    for _ in range(settings["scalp_strands"]):
        angle = rng.uniform(-math.pi, math.pi)
        start = rng.uniform(.14, .66)
        stop = rng.uniform(max(start + .07, .70), .995)
        toward_side = math.copysign(1, math.sin(angle + .25))
        bend = toward_side * rng.uniform(.13, .39) + rng.uniform(-.10, .10)
        breadth = rng.uniform(.0011, .00245)
        lift = rng.uniform(.0024, .011)
        path, radii = [], []
        count = 10
        for i in range(count):
            t = i / (count - 1)
            point, normal = surface_at(angle + bend * math.sin(t * math.pi * .75),
                                       start + (stop - start) * t)
            path.append(point + normal * (.0021 + lift * math.sin(math.pi * t)))
            radii.append(breadth * (.38 + .68 * math.sin(math.pi * (t ** .74))))
        tone = rng.uniform(.035, .118)
        strand(path, radii, (tone, tone * .70, tone * .55))

    for _ in range(settings["edge_strands"]):
        angle = rng.uniform(-1.55, 1.55)
        span = rng.uniform(.012, .061)
        curve = rng.uniform(-.135, .125)
        lift = rng.uniform(.002, .009)
        path, radii = [], []
        count = 8
        for i in range(count):
            t = i / (count - 1)
            tail = .956 + (span + .044) * t
            point, normal = surface_at(angle + curve * t ** 1.4, tail)
            hover = .006 + lift * math.sin(math.pi * t) - .011 * t ** 2
            path.append(point + normal * hover)
            radii.append((.0018 - .00165 * t) * rng.uniform(.87, 1.10))
        tone = rng.uniform(.044, .097)
        strand(path, radii, (tone, tone * .68, tone * .51))

    obj = make_mesh("Scalp strands and tapered hairline", vertices, faces, [material_hair])
    obj["fineHair"] = True
    palette = obj.data.color_attributes.new(name="Strand color", type="FLOAT_COLOR", domain="POINT")
    for index, color in enumerate(colors):
        palette.data[index].color = (*(linear(v) for v in color), 1)
    bind(obj, [{"head": 1}] * len(vertices))
