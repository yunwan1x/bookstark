"""Pack repeated world-coordinate paths as integer deltas, retaining every source value."""
import base64
import json
import math
import re


def varint(stream, value):
    while value >= 128:
        stream.append((value & 127) | 128)
        value >>= 7
    stream.append(value)


def path_byte_planes(stream):
    """Gather bytes by their position in each varint so ZIP can compress similar values together."""
    planes = [bytearray() for _ in range(5)]
    plane = 0
    for byte in stream:
        planes[plane].append(byte)
        plane = plane + 1 if byte & 128 else 0
    assert plane == 0
    result = bytearray()
    for values in planes[:-1]:
        varint(result, len(values))
    for values in planes:
        result.extend(values)
    return result


def path_columns(stream):
    """Separate headers, origins and offsets so each ZIP stream repeats similar bytes."""
    columns = [bytearray() for _ in range(5)]
    position = 0

    def copy_varint(column):
        nonlocal position
        start = position
        value = shift = 0
        while True:
            byte = stream[position]
            position += 1
            value |= (byte & 127) << shift
            if byte < 128:
                columns[column].extend(stream[start:position])
                return value
            shift += 7

    while position < len(stream):
        count = copy_varint(0) // 4
        copy_varint(1)
        copy_varint(2)
        for _ in range(count - 1):
            copy_varint(3)
            copy_varint(4)
    result = bytearray()
    parts = [path_byte_planes(column) for column in columns]
    for part in parts:
        varint(result, len(part))
    for part in parts:
        result.extend(part)
    return result


def pack_placements(source, name, scales):
    """Pack surveyed positions by column, leaving the editable source table intact."""
    match = re.search(rf"^export const {name}\s*=\s*(\[[^\n]+\]);$", source, re.MULTILINE)
    if not match:
        raise ValueError(f"Missing placement table: {name}")
    rows = json.loads(match[1])
    tails = {i:row[len(scales):] for i, row in enumerate(rows) if len(row) > len(scales)}
    stream = bytearray()
    for column, scale in enumerate(scales):
        previous = 0
        for row in rows:
            if not scale and column >= len(row):
                varint(stream, 0)
                continue
            value = row[column]
            if not scale:
                if type(value) is not int or value < 0:
                    raise ValueError(f"Invalid placement index: {name} column {column}")
                varint(stream, value + 1)
                continue
            fixed = round(value * scale)
            if fixed / scale != value:
                raise ValueError(f"Placement would lose precision: {name} column {column}")
            if value == 0 and math.copysign(1, value) < 0:
                varint(stream, 0)
            else:
                delta = fixed - previous
                varint(stream, 2 * delta + 1 if delta >= 0 else -2 * delta)
            previous = fixed
    data = base64.b64encode(stream).decode()
    extra = ',' + json.dumps(tails, ensure_ascii=False, separators=(',', ':')) if tails else ''
    export = f'export const {name}=expandPlacementRows("{data}",{len(rows)},{scales}{extra});'
    return "import {expandPlacementRows} from './map-paths.js';\n" + source[:match.start()] + export + source[match.end():]


def pack_map(source, path_file=None):
    data = json.loads(source)
    stream = bytearray()
    paths = {}

    def path_id(points):
        if len(points) < 2 or not all(isinstance(p, list) and len(p) == 2 and
                all(type(n) in (int, float) for n in p) for p in points):
            return None
        if any(n == 0 and math.copysign(1, n) < 0 for p in points for n in p):
            return None
        for precision, scale in enumerate((1, 10, 100, 1000)):
            ints = [(round(x * scale), round(z * scale)) for x, z in points]
            if all(abs(a) < 2**28 and abs(b) < 2**28 and a/scale == x and b/scale == z
                    for (a, b), (x, z) in zip(ints, points)):
                break
        else:
            return None
        record = bytearray()
        varint(record, len(points) * 4 + precision)
        last_x = last_z = 0
        for x, z in ints:
            for delta in (x-last_x, z-last_z):
                varint(record, 2*delta if delta >= 0 else -2*delta-1)
            last_x, last_z = x, z
        key = bytes(record)
        if key not in paths:
            paths[key] = len(stream)
            stream.extend(record)
            return '~p'
        return '~p' + format(paths[key], 'x')

    def walk(value):
        if isinstance(value, list):
            return path_id(value) or [walk(x) for x in value]
        if isinstance(value, dict):
            # Object.keys visits integer-index keys before the remaining keys in JavaScript.
            indices = sorted((key for key in value if re.fullmatch(r'0|[1-9][0-9]{0,9}', key)
                              and int(key) < 4294967295), key=int)
            ordered = dict.fromkeys(indices)
            ordered.update(value)
            return {key: walk(child) for key, child in ordered.items()}
        if isinstance(value, str) and value.startswith('~'):
            return '~' + value
        return value
    tree = walk(data)
    if not stream:
        return source
    encoded = {'encoding':'path-deltas-2'}
    if path_file is None:
        encoded['bytes'] = base64.b64encode(stream).decode()
    else:
        path_file.write_bytes(path_columns(stream))
        encoded['encoding'] = 'path-deltas-4'
        encoded['pathFile'] = path_file.name
    encoded['data'] = tree
    return json.dumps(encoded, ensure_ascii=False, separators=(',', ':')).encode()
