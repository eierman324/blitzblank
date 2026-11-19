// Erzeugt die PNG-App-Icons (192/512) passend zu public/icon.svg – ohne externe Bildbibliothek.
// Aufruf: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const INK = [0x14, 0x26, 0x2b];
const TILE = [0xee, 0xf3, 0xf2];
const FREI = [0x1e, 0x8a, 0x4c];

function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Pixel im 512er-Koordinatensystem des SVG bestimmen (maskable: volle Fläche, kein Radius). */
function pixel(x, y) {
  // Rahmen (Schild)
  const inOuter = x >= 84 && x <= 428 && y >= 120 && y <= 392;
  const inInner = x >= 108 && x <= 404 && y >= 144 && y <= 368;
  if (inOuter && !inInner) return TILE;
  // Schlossscheibe (Halbkreis) und Sockel
  const dx = x - 256;
  const dy = y - 300;
  if (y <= 300 && dx * dx + dy * dy <= 80 * 80) return FREI;
  if (x >= 164 && x <= 348 && y >= 300 && y <= 324) return TILE;
  return INK;
}

function png(size) {
  const rows = [];
  const scale = 512 / size;
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      // 2x2-Supersampling für glatte Kanten
      const acc = [0, 0, 0];
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const c = pixel((x + ox) * scale, (y + oy) * scale);
        acc[0] += c[0];
        acc[1] += c[1];
        acc[2] += c[2];
      }
      row[1 + x * 3] = acc[0] / 4;
      row[2 + x * 3] = acc[1] / 4;
      row[3 + x * 3] = acc[2] / 4;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // Bittiefe
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  writeFileSync(new URL(`../src/web/public/icon-${size}.png`, import.meta.url), png(size));
  console.log(`icon-${size}.png`);
}
