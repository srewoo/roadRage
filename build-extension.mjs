// Packages the built browser game as an unpacked Chrome extension (Manifest V3).
// Run after build.mjs:  node build.mjs && node build-extension.mjs
// Output: dist-extension/ (load it from chrome://extensions with Developer mode on).
import {cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {deflateSync} from 'node:zlib';

const root = new URL('./', import.meta.url);
const web = new URL('dist/', root);
const source = new URL('extension/', root);
const out = new URL('dist-extension/', root);

// The extension ships exactly what the web build ships, so a stale or missing
// web build must stop the package instead of producing a broken extension.
const page = await readFile(new URL('index.html', web), 'utf8').catch(() => {
  throw new Error('dist/index.html is missing. Run "node build.mjs" first.');
});
// Manifest V3 pages may only run scripts loaded from the package itself.
const inlineScript = /<script(?![^>]*\bsrc=)[^>]*>/i.test(page);
const inlineHandler = /<[^>]+\son[a-z]+\s*=/i.test(page);
const remoteAsset = /\b(?:src|href)="(?:https?:)?\/\//i.test(page);
if (inlineScript || inlineHandler || remoteAsset) {
  throw new Error('dist/index.html uses inline or remote code, which Manifest V3 blocks.');
}

const manifest = JSON.parse(await readFile(new URL('manifest.json', source), 'utf8'));

await rm(out, {recursive: true, force: true});
await mkdir(new URL('icons/', out), {recursive: true});
await cp(web, out, {recursive: true, filter: path => !path.endsWith('.DS_Store')});
await cp(new URL('manifest.json', source), new URL('manifest.json', out));
await cp(new URL('background.js', source), new URL('background.js', out));

// Icons are drawn from the same geometry as dist/assets/mark.svg. Chrome does
// not accept SVG icons, and drawing them here keeps the build free of packages.
const RED = [0xdf, 0x3a, 0x23], CREAM = [0xff, 0xf5, 0xde];
const UNIT = 56, MARK_DROP = 6, CORNER = 10, SAMPLES = 4;
const MARK = [
  [[4, 34], [22, 8], [29, 8], [11, 34]],
  [[18, 34], [35, 9], [47, 34], [37, 34], [32, 23], [25, 34]]
].map(shape => shape.map(([x, y]) => [x, y + MARK_DROP]));

function inside(shape, x, y) {
  let hit = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, ay] = shape[i], [bx, by] = shape[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

function inPlate(x, y) {
  const dx = Math.max(CORNER - x, x - (UNIT - CORNER), 0);
  const dy = Math.max(CORNER - y, y - (UNIT - CORNER), 0);
  return dx * dx + dy * dy <= CORNER * CORNER;
}

function drawIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const total = SAMPLES * SAMPLES;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let plate = 0, mark = 0;
    for (let sy = 0; sy < SAMPLES; sy++) for (let sx = 0; sx < SAMPLES; sx++) {
      const x = (px + (sx + .5) / SAMPLES) * UNIT / size;
      const y = (py + (sy + .5) / SAMPLES) * UNIT / size;
      if (!inPlate(x, y)) continue;
      plate++;
      if (MARK.some(shape => inside(shape, x, y))) mark++;
    }
    const at = (py * size + px) * 4, blend = plate ? mark / plate : 0;
    for (let c = 0; c < 3; c++) pixels[at + c] = Math.round(RED[c] + (CREAM[c] - RED[c]) * blend);
    pixels[at + 3] = Math.round(255 * plate / total);
  }
  return pixels;
}

const CRC = Uint32Array.from({length: 256}, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  let crc = 0xffffffff;
  for (const byte of body) crc = CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  const frame = Buffer.alloc(8 + body.length);
  frame.writeUInt32BE(data.length, 0);
  body.copy(frame, 4);
  frame.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 4 + body.length);
  return frame;
}

function png(size) {
  const pixels = drawIcon(size), row = size * 4;
  const raw = Buffer.alloc((row + 1) * size); // each row starts with filter byte 0
  for (let y = 0; y < size; y++) pixels.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw, {level: 9})), chunk('IEND', Buffer.alloc(0))
  ]);
}

const sizes = Object.keys(manifest.icons).map(Number);
await Promise.all(sizes.map(size => writeFile(new URL('icons/icon-' + size + '.png', out), png(size))));
console.log('roadRage ' + manifest.version + ' extension written to dist-extension/ (' + sizes.length + ' icons).');
