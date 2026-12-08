/* Yangshipin PG00000004 protobuf directory reader */
(() => {
  'use strict';

  const decode = new TextDecoder();

  function parseFields(bytes) {
    let pos = 0;
    const parts = new Map();
    function readVarint() {
      let value = 0;
      for (let shift = 0; pos < bytes.length && shift < 53; shift += 7) {
        const b = bytes[pos++];
        value += (b & 127) * (2 ** shift);
        if (!(b & 128) && Number.isSafeInteger(value)) return value;
      }
      throw new Error('invalid varint');
    }
    while (pos < bytes.length) {
      const tag = readVarint();
      const wire = tag % 8;
      const field = Math.floor(tag / 8);
      if (!field) throw new Error('invalid field tag');
      if (wire === 0) {
        readVarint();
        continue;
      }
      const length = wire === 2 ? readVarint() : wire === 1 ? 8 : wire === 5 ? 4 : -1;
      if (length < 0 || length > bytes.length - pos) throw new Error('invalid length');
      if (wire === 2) {
        if (!parts.has(field)) parts.set(field, []);
        parts.get(field).push(bytes.subarray(pos, pos + length));
      }
      pos += length;
    }
    return parts;
  }

  function parseDirectory(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const readText = (row, key) => {
      const arr = row.get(key);
      return arr && arr[0] ? decode.decode(arr[0]) : '';
    };
    const entries = [];
    for (const page of parseFields(bytes).get(2) || []) {
      for (const mod of parseFields(page).get(2) || []) {
        const block = parseFields(mod);
        if (readText(block, 2) !== 'tvChannel') continue;
        for (const item of block.get(15) || []) {
          const row = parseFields(item);
          const name = readText(row, 2);
          const pid = readText(row, 4);
          const stream = readText(row, 6);
          if (name && /^[1-9][0-9]{0,18}$/.test(pid) && /^[1-9][0-9]{0,18}$/.test(stream)) {
            entries.push({ name, pid, stream });
          }
        }
      }
    }
    return entries;
  }

  globalThis.LiveTVYspDirectory = Object.freeze({ parseDirectory });
})();
