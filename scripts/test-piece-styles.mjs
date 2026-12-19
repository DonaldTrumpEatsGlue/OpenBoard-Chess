// Verify the piece collection catalog, PNG files, transparency, and board-theme mapping.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const loadGlobalScript = (relativePath, name) => {
  const context = { window: {} };
  context.window = context;
  vm.runInNewContext(readFileSync(resolve(root, relativePath), 'utf8'), context, { filename: relativePath });
  return context[name] ?? context.window[name];
};

const meta = loadGlobalScript('src/piece-styles.js', 'OpenboardPieceStyles');
const visualThemes = loadGlobalScript('src/visual-themes.js', 'OpenboardVisualStyles');
const catalog = JSON.parse(readFileSync(resolve(root, 'piece-styles/catalog.json'), 'utf8'));

assert.ok(meta, 'OpenboardPieceStyles must exist');
assert.ok(Array.isArray(visualThemes) && visualThemes.length > 0, 'visual themes must exist');
assert.ok(Array.isArray(meta.pieceSlugs) && meta.pieceSlugs.length === 48, '48 piece types are required');
assert.equal(new Set(meta.pieceSlugs).size, 48, 'piece slugs must be unique');
assert.ok(meta.collections.length >= 100, `expected 100+ piece collections, found ${meta.collections.length}`);

const newStyles = meta.collections.filter((style) => style.source === 'new-vector');
assert.ok(newStyles.length >= 30, `expected at least 30 new collections, found ${newStyles.length}`);
assert.ok(newStyles.every((style) => style.kind === 'complete'), 'every new collection must be complete');

// Catalog and runtime catalog must list the same collections.
const catalogById = new Map(catalog.collections.map((entry) => [entry.id, entry]));
assert.equal(catalog.collections.length, meta.collections.length, 'catalog.json and piece-styles.js collection counts must match');
const ids = new Set();
for (const style of meta.collections) {
  assert.ok(!ids.has(style.id), `duplicate collection id: ${style.id}`);
  ids.add(style.id);
  const entry = catalogById.get(style.id);
  assert.ok(entry, `catalog entry missing for ${style.id}`);
  assert.ok(entry.preview && existsSync(resolve(root, entry.preview.replace(/^\.\//, ''))), `preview missing for ${style.id}`);
  if (style.kind === 'complete') {
    assert.equal(style.pieces.length, 48, `${style.id} must include all 48 piece types`);
    assert.equal(entry.png_count, 96, `${style.id} must list 96 PNGs (48 types x 2 sides)`);
  }
  for (const slug of style.pieces) {
    for (const side of ['w', 'b']) {
      const relative = entry.assets?.[slug]?.[side];
      assert.ok(relative, `catalog asset missing for ${style.id}/${slug}/${side}`);
      assert.ok(existsSync(resolve(root, relative)), `file missing: ${relative}`);
    }
  }
}

assert.ok(meta.original && meta.original.id === 'supplied', 'original collection must be the default');
assert.equal(meta.original.pieces.length, 48, 'original collection must include all 48 piece types');

// Auto mapping must cover every visual board theme with a complete collection.
const themeIds = Array.from(visualThemes, (theme) => theme.id).sort();
const autoKeys = Object.keys(meta.autoMap || {}).sort();
assert.deepEqual(autoKeys, themeIds, 'auto mapping must cover exactly the visual board themes');
for (const [themeId, collectionId] of Object.entries(meta.autoMap)) {
  const style = meta.collections.find((item) => item.id === collectionId);
  assert.ok(style, `auto mapping for ${themeId} points to missing collection ${collectionId}`);
  assert.equal(style.kind, 'complete', `auto mapping for ${themeId} must use a complete collection`);
}
for (const style of newStyles) {
  for (const themeId of style.matchThemes || []) {
    assert.ok(themeIds.includes(themeId), `${style.id} matchThemes has unknown theme ${themeId}`);
  }
}

function readPng(relativePath) {
  const buffer = readFileSync(resolve(root, relativePath));
  assert.equal(buffer.toString('hex', 0, 8), '89504e470d0a1a0a', `not a PNG: ${relativePath}`);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const bitDepth = buffer[24];
  const colorType = buffer[25];
  const interlace = buffer[28];
  assert.equal(width, 128, `${relativePath} width must be 128`);
  assert.equal(height, 128, `${relativePath} height must be 128`);
  assert.equal(bitDepth, 8, `${relativePath} bit depth must be 8`);
  assert.equal(colorType, 6, `${relativePath} must be RGBA`);
  assert.equal(interlace, 0, `${relativePath} must not be interlaced`);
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
    const filter = raw[readOffset];
    readOffset += 1;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[readOffset];
      readOffset += 1;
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
  return { pixels, width, height };
}

function imageStats(relativePath) {
  const { pixels, width, height } = readPng(relativePath);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let transparent = 0;
  let visible = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = pixels[(y * width + x) * 4 + 3];
      if (alpha > 24) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      if (alpha === 0) transparent += 1;
      if (alpha > 200) visible += 1;
    }
  }
  const cornerAlpha = [
    pixels[3],
    pixels[(width - 1) * 4 + 3],
    pixels[(height - 1) * width * 4 + 3],
    pixels[(height * width - 1) * 4 + 3],
  ];
  return { minX, minY, maxX, maxY, transparent, visible, cornerAlpha, pixels };
}

let checkedPngs = 0;
const checkedCollections = [];
for (const style of meta.collections) {
  const entry = catalogById.get(style.id);
  checkedCollections.push(style.id);
  const bounds = [];
  for (const slug of style.pieces) {
    for (const side of ['w', 'b']) {
      const relative = entry.assets[slug][side];
      const stats = imageStats(relative);
      checkedPngs += 1;
      assert.ok(stats.transparent > 128 * 128 * 0.15, `${relative} must have a transparent background`);
      assert.ok(stats.visible > 300, `${relative} must contain visible piece artwork`);
      assert.ok(stats.maxX >= stats.minX && stats.maxY >= stats.minY, `${relative} is empty`);
      for (const alpha of stats.cornerAlpha) {
        assert.ok(alpha <= 24, `${relative} corners must be transparent`);
      }
      if (style.source === 'new-vector') {
        assert.ok(stats.minX >= 2 && stats.maxX <= 125 && stats.minY >= 2 && stats.maxY <= 125, `${relative} is cropped at the edge`);
        assert.ok(stats.maxX - stats.minX >= 18 && stats.maxY - stats.minY >= 48, `${relative} is too small`);
        bounds.push({ file: relative, side, slug, ...stats, pixels: undefined });
      }
    }
  }
  if (style.source === 'new-vector') {
    const maxYs = bounds.map((item) => item.maxY);
    const minYs = bounds.map((item) => item.minY);
    assert.ok(Math.max(...maxYs) - Math.min(...maxYs) <= 14, `${style.id} has an uneven baseline`);
    assert.ok(Math.min(...maxYs) >= 100 && Math.max(...maxYs) <= 126, `${style.id} baseline is out of range`);
    assert.ok(Math.min(...minYs) >= 4, `${style.id} top is too close to the edge`);
    for (const slug of meta.pieceSlugs) {
      const white = bounds.find((item) => item.slug === slug && item.side === 'w');
      const black = bounds.find((item) => item.slug === slug && item.side === 'b');
      assert.ok(Math.abs(white.maxX - black.maxX) <= 6 && Math.abs(white.maxY - black.maxY) <= 6 && Math.abs(white.minX - black.minX) <= 6, `${style.id}/${slug} White and Black artwork are not aligned`);
    }
  }
}

// The original collection PNGs must stay usable too.
for (const slug of meta.pieceSlugs) {
  for (const [folder, prefix] of [['White', 'white'], ['Black', 'black']]) {
    const relative = `pieces/${folder}/${prefix}-${slug}.png`;
    const stats = imageStats(relative);
    assert.ok(stats.transparent > 0 && stats.visible > 300, `${relative} must be valid artwork`);
    checkedPngs += 1;
  }
}

// No two new collections may share the same artwork file, and each must have distinct art.
const newHashes = new Map();
for (const style of newStyles) {
  const entry = catalogById.get(style.id);
  for (const slug of meta.pieceSlugs) {
    for (const side of ['w', 'b']) {
      const relative = entry.assets[slug][side];
      const hash = createHash('sha256').update(readFileSync(resolve(root, relative))).digest('hex');
      const key = `${slug}/${side}`;
      if (!newHashes.has(key)) newHashes.set(key, new Map());
      assert.ok(!newHashes.get(key).has(hash), `${style.id} repeats artwork from ${newHashes.get(key).get(hash)} for ${key}`);
      newHashes.get(key).set(hash, style.id);
    }
  }
}

console.log(`Piece style verification passed:`);
console.log(`- ${meta.collections.length} collections checked (${newStyles.length} new vector collections, ${meta.collections.filter((s) => s.kind === 'partial').length} partial)`);
console.log(`- ${checkedPngs} PNG files checked: 128x128, RGBA, transparent background, non-empty artwork`);
console.log(`- ${Object.keys(meta.autoMap).length} board themes mapped to complete piece collections`);
console.log(`- New collection artwork hashes are unique (${newHashes.size} piece/side variants)`);
