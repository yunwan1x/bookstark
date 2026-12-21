// Lightweight pure-JS TrueType cmap (format 4 & format 12) parser.
// Extracts the Unicode codepoint Set covered by a .ttf/.otf font ArrayBuffer.

export function parseTtfCmap(buffer) {
  const view = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer, buffer.byteOffset || 0, buffer.byteLength);
  const covered = new Set();
  if (view.byteLength < 12) return covered;

  const numTables = view.getUint16(4, false);
  let cmapOffset = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > view.byteLength) break;
    const tag = String.fromCharCode(
      view.getUint8(rec),
      view.getUint8(rec + 1),
      view.getUint8(rec + 2),
      view.getUint8(rec + 3)
    );
    if (tag === 'cmap') {
      cmapOffset = view.getUint32(rec + 8, false);
      break;
    }
  }
  if (cmapOffset < 0 || cmapOffset + 4 > view.byteLength) return covered;

  const numSubtables = view.getUint16(cmapOffset + 2, false);
  let bestOffset = -1;
  let bestRank = -1;

  for (let i = 0; i < numSubtables; i++) {
    const rec = cmapOffset + 4 + i * 8;
    if (rec + 8 > view.byteLength) break;
    const platformId = view.getUint16(rec, false);
    const encodingId = view.getUint16(rec + 2, false);
    const relOffset = view.getUint32(rec + 4, false);
    const subOffset = cmapOffset + relOffset;
    if (subOffset + 2 > view.byteLength) continue;
    const fmt = view.getUint16(subOffset, false);

    let rank = -1;
    if (fmt === 12 && (platformId === 3 && encodingId === 10 || platformId === 0)) rank = 4;
    else if (fmt === 4 && platformId === 3 && encodingId === 1) rank = 3;
    else if (fmt === 4 && platformId === 0) rank = 2;
    else if (fmt === 12) rank = 1;

    if (rank > bestRank) {
      bestRank = rank;
      bestOffset = subOffset;
    }
  }

  if (bestOffset < 0) return covered;
  const format = view.getUint16(bestOffset, false);

  if (format === 4) {
    const segCount = view.getUint16(bestOffset + 6, false) >> 1;
    const endCodesOff = bestOffset + 14;
    const startCodesOff = endCodesOff + segCount * 2 + 2;
    const idDeltaOff = startCodesOff + segCount * 2;
    const idRangeOff = idDeltaOff + segCount * 2;

    for (let i = 0; i < segCount; i++) {
      const endCode = view.getUint16(endCodesOff + i * 2, false);
      const startCode = view.getUint16(startCodesOff + i * 2, false);
      if (startCode === 0xFFFF && endCode === 0xFFFF) break;
      const idDelta = view.getInt16(idDeltaOff + i * 2, false);
      const rangeOffset = view.getUint16(idRangeOff + i * 2, false);

      for (let cp = startCode; cp <= endCode; cp++) {
        let gid = 0;
        if (rangeOffset === 0) {
          gid = (cp + idDelta) & 0xFFFF;
        } else {
          const glyphIdxOff = idRangeOff + i * 2 + rangeOffset + (cp - startCode) * 2;
          if (glyphIdxOff + 2 <= view.byteLength) {
            const raw = view.getUint16(glyphIdxOff, false);
            gid = raw === 0 ? 0 : (raw + idDelta) & 0xFFFF;
          }
        }
        if (gid !== 0) covered.add(cp);
      }
    }
  } else if (format === 12) {
    const numGroups = view.getUint32(bestOffset + 12, false);
    let pos = bestOffset + 16;
    for (let i = 0; i < numGroups; i++, pos += 12) {
      if (pos + 12 > view.byteLength) break;
      const startChar = view.getUint32(pos, false);
      const endChar = view.getUint32(pos + 4, false);
      const startGlyph = view.getUint32(pos + 8, false);
      if (startGlyph === 0 && startChar === endChar) continue;
      const cap = Math.min(endChar, startChar + 131072);
      for (let cp = startChar; cp <= cap; cp++) {
        covered.add(cp);
      }
    }
  }

  return covered;
}
