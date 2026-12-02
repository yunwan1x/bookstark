import qrcode from "qrcode-generator";
import jsQR from "jsqr";
import { zipSync } from "fflate";

// Enable full UTF-8 byte mode for Chinese & Unicode text
qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(String(s || "")));

function createMatrix(text, eccLevel = "H") {
  const level = ["L", "M", "Q", "H"].includes(String(eccLevel).toUpperCase())
    ? String(eccLevel).toUpperCase()
    : "H";
  const qr = qrcode(0, level);
  qr.addData(String(text || " "), "Byte");
  qr.make();
  const size = qr.getModuleCount();
  const grid = new Uint8Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      grid[r * size + c] = qr.isDark(r, c) ? 1 : 0;
    }
  }
  return {
    size,
    grid,
    isDark(r, c) {
      if (r < 0 || c < 0 || r >= size || c >= size) return false;
      return grid[r * size + c] === 1;
    },
  };
}

function decodeRGBA(data, width, height) {
  return jsQR(data, width, height, { inversionAttempts: "attemptBoth" });
}

function zipFiles(entries) {
  return zipSync(entries, { level: 6 });
}

window.QREngine = { createMatrix, decodeRGBA, zipFiles };
