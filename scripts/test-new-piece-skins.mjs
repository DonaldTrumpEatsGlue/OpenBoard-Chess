// Verify the 12 material piece skins: 48 piece IDs, White/Black pairs, size, transparency, and preserved alpha masks.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const expected = [
  'aurora-borealis', 'garnet-velvet', 'cobalt-enamel', 'verdigris-bronze',
  'moonstone-silver', 'amber-resin', 'crimson-lacquer', 'lichen-stone',
  'opal-mist', 'frosted-slate', 'rosewood-porcelain', 'solar-brass',
];
const catalog = JSON.parse(readFileSync(resolve(root, 'piece-styles/catalog.json'), 'utf8'));
const pieceSlugs = catalog.piece_slugs;
const themes = expected.map((id) => {
  const paths = {};
  for (const slug of pieceSlugs) {
    paths[`white_${slug}`] = `pieces/themes/${id}/White/white-${slug}.png`;
    paths[`black_${slug}`] = `pieces/themes/${id}/Black/black-${slug}.png`;
  }
  return { id, paths };
});
assert.equal(pieceSlugs.length, 48);

function readPng(path) {
  const buffer = readFileSync(path);
  assert.equal(buffer.toString('hex', 0, 8), '89504e470d0a1a0a', `not a PNG: ${path}`);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  assert.equal(width, 128, `${path} width`);
  assert.equal(height, 128, `${path} height`);
  assert.equal(buffer[24], 8, `${path} bit depth`);
  assert.equal(buffer[25], 6, `${path} must be RGBA`);
  const idat = [];
  let offset = 8;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') idat.push(buffer.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const pixels = Buffer.alloc(height * stride);
  let readOffset = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[readOffset++];
    for (let x = 0; x < stride; x += 1) {
      const value = raw[readOffset++];
      const left = x >= 4 ? pixels[y * stride + x - 4] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upLeft = x >= 4 && y > 0 ? pixels[(y - 1) * stride + x - 4] : 0;
      let decoded = value;
      if (filter === 1) decoded = value + left;
      else if (filter === 2) decoded = value + up;
      else if (filter === 3) decoded = value + ((left + up) >> 1);
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - up);
        const pc = Math.abs(estimate - upLeft);
        decoded = value + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft);
      }
      pixels[y * stride + x] = decoded & 255;
    }
  }
  return { pixels };
}

const originals = new Map();
for (const slug of pieceSlugs) {
  for (const [side, prefix] of [['w', 'white'], ['b', 'black']]) {
    const folder = side === 'w' ? 'White' : 'Black';
    const data = readPng(resolve(root, 'pieces', folder, `${prefix}-${slug}.png`));
    originals.set(`${side}:${slug}`, data.pixels);
  }
}

let pngCount = 0;
let pairs = 0;
for (const theme of themes) {
  assert.ok(catalog.collections.some((entry) => entry.id === theme.id && entry.source === 'material-skin'), `${theme.id} missing from catalog`);
  assert.equal(Object.keys(theme.paths).length, 96, `${theme.id} path count`);
  for (const slug of pieceSlugs) {
    for (const [key, side, prefix] of [['w', 'White', 'white'], ['b', 'Black', 'black']]) {
      const relative = theme.paths[`${prefix}_${slug}`];
      const expectedPath = `pieces/themes/${theme.id}/${side}/${prefix}-${slug}.png`;
      assert.equal(relative, expectedPath, `${theme.id}/${slug}/${key} path`);
      const target = resolve(root, relative);
      assert.ok(existsSync(target), `missing ${relative}`);
      const { pixels } = readPng(target);
      const original = originals.get(`${key}:${slug}`);
      let transparent = 0;
      let visible = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        assert.equal(pixels[i + 3], original[i + 3], `${relative} alpha mask differs from original at pixel ${i / 4}`);
        if (pixels[i + 3] === 0) transparent += 1;
        if (pixels[i + 3] > 200) visible += 1;
      }
      assert.ok(transparent > 128 * 128 * 0.15, `${relative} lacks transparency`);
      assert.ok(visible > 300, `${relative} has no visible artwork`);
      pngCount += 1;
    }
    const white = readPng(resolve(root, 'pieces/themes', theme.id, 'White', `white-${slug}.png`)).pixels;
    const black = readPng(resolve(root, 'pieces/themes', theme.id, 'Black', `black-${slug}.png`)).pixels;
    assert.notEqual(Buffer.compare(white, black), 0, `${theme.id}/${slug} White and Black must differ`);
    pairs += 1;
  }
  const preview = resolve(root, 'piece-styles/previews', `${theme.id}.png`);
  assert.ok(existsSync(preview), `missing preview for ${theme.id}`);
}
assert.equal(pngCount, 1152, 'total new PNG count');
assert.equal(pairs, 576, 'white/black pair count');
console.log('New piece skin verification passed:');
console.log(`- 12 skins, 48 piece IDs each, ${pngCount} PNGs (${pairs} White/Black pairs)`);
console.log('- Every image is 128x128 RGBA, transparent, non-empty, and keeps the original alpha mask');
