// Zero-dependency multi-page A4 PDF 1.4 writer embedding JPEG pages directly.

export function buildPdfFromJpegs(pages) {
  // pages: Array<{ jpeg: Uint8Array, width: number, height: number }>
  if (!pages || !pages.length) throw new Error('No pages to export');

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0]; // object 0 is free
  let pos = 0;

  const pushBytes = (u8) => {
    chunks.push(u8);
    pos += u8.length;
  };
  const pushStr = (s) => pushBytes(encoder.encode(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object numbering:
  // 1 = Catalog, 2 = Pages
  // For page i (0-based):
  //   imgObj     = 3 + i * 3
  //   contentObj = 4 + i * 3
  //   pageObj    = 5 + i * 3
  const pageObjNums = pages.map((_, i) => 5 + i * 3);

  const writeObj = (num, bodyFn) => {
    offsets[num] = pos;
    pushStr(`${num} 0 obj\n`);
    bodyFn();
    pushStr('\nendobj\n');
  };

  writeObj(1, () => {
    pushStr('<< /Type /Catalog /Pages 2 0 R >>');
  });

  writeObj(2, () => {
    const kids = pageObjNums.map((n) => `${n} 0 R`).join(' ');
    pushStr(`<< /Type /Pages /Kids [ ${kids} ] /Count ${pages.length} >>`);
  });

  // A4 dimensions in PDF points (210mm x 297mm @ 72pt/in)
  const ptW = '595.28';
  const ptH = '841.89';

  pages.forEach((p, i) => {
    const imgNum = 3 + i * 3;
    const contentNum = 4 + i * 3;
    const pageNum = 5 + i * 3;
    const jpeg = p.jpeg instanceof Uint8Array ? p.jpeg : new Uint8Array(p.jpeg);

    writeObj(imgNum, () => {
      pushStr(
        `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
      );
      pushBytes(jpeg);
      pushStr('\nendstream');
    });

    const content = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(content);
    writeObj(contentNum, () => {
      pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
      pushBytes(contentBytes);
      pushStr('endstream');
    });

    writeObj(pageNum, () => {
      pushStr(
        `<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${ptW} ${ptH} ] ` +
        `/Resources << /XObject << /Im0 ${imgNum} 0 R >> >> /Contents ${contentNum} 0 R >>`
      );
    });
  });

  const xrefPos = pos;
  const totalObjs = 2 + pages.length * 3 + 1;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(pos);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return out;
}
