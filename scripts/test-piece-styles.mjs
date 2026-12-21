// Verify the independent piece-skin catalogue, board themes, PNG files, and transparency.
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
const catalog = JSON.parse(readFileSync(resolve(root, 'piece-skins/catalog.json'), 'utf8'));
const css = readFileSync(resolve(root, 'src/style.css'), 'utf8');

assert.ok(meta, 'OpenboardPieceStyles must exist');
assert.ok(Array.isArray(visualThemes) && visualThemes.length === 50, `expected 50 board themes, found ${visualThemes?.length}`);
assert.ok(Array.isArray(meta.pieceSlugs) && meta.pieceSlugs.length === 48, '48 piece types are required');
assert.equal(new Set(meta.pieceSlugs).size, 48, 'piece slugs must be unique');
assert.equal(meta.collections.length, 50, `expected 50 piece skins, found ${meta.collections.length}`);
assert.equal(meta.version, 3, 'piece-skin catalogue must be version 3');

// Catalog and runtime catalogue must list the same skins.
assert.equal(catalog.version, 3, 'piece-skins/catalog.json must be version 3');
assert.equal(catalog.skin_count, 50, 'catalog must list 50 skins');
assert.equal(catalog.piece_type_count, 48, 'catalog must list 48 piece types');
assert.equal(catalog.assets_per_skin, 96, 'each skin must list 96 assets');
assert.deepEqual(catalog.piece_slugs, [...meta.pieceSlugs], 'catalog and runtime piece slugs must match');
const catalogById = new Map(catalog.skins.map((entry) => [entry.id, entry]));
assert.equal(catalogById.size, 50, 'skin ids must be unique');
const categories = new Set(catalog.categories);
assert.equal(categories.size, 5, 'expected 5 skin categories');

const ids = new Set();
const seenHashes = new Map();
let checkedPngs = 0;
for (const style of meta.collections) {
  assert.ok(!ids.has(style.id), `duplicate skin id: ${style.id}`);
  ids.add(style.id);
  assert.equal(style.kind, 'complete', `${style.id} must be complete`);
  assert.equal(style.source, 'fresh-vector-skin', `${style.id} must use the fresh vector skin source`);
  assert.equal(style.pieces.length, 48, `${style.id} must include all 48 piece types`);
  assert.equal(style.assetBase, `./piece-skins/${style.id}`, `${style.id} asset base must point at its skin folder`);
  assert.equal(style.preview, `./piece-skins/previews/${style.id}.png`, `${style.id} preview path must match`);
  assert.ok(existsSync(resolve(root, style.preview.replace(/^\.\//, ''))), `preview missing for ${style.id}`);
  assert.ok(categories.has(style.categoryName), `${style.id} has unknown category ${style.categoryName}`);
  const entry = catalogById.get(style.id);
  assert.ok(entry, `catalog entry missing for ${style.id}`);
  assert.equal(entry.name, style.name, `${style.id} name must match catalog.json`);
  assert.equal(entry.categoryName, style.categoryName, `${style.id} category must match catalog.json`);
  assert.equal(entry.material, style.material, `${style.id} material must match catalog.json`);
  assert.equal(entry.description, style.description, `${style.id} description must match catalog.json`);
  for (const slug of meta.pieceSlugs) {
    for (const [sideFolder, prefix] of [['White', 'white'], ['Black', 'black']]) {
      const relative = `piece-skins/${style.id}/${sideFolder}/${prefix}-${slug}.png`;
      const buffer = readFileSync(resolve(root, relative));
      assert.equal(buffer.toString('hex', 0, 8), '89504e470d0a1a0a', `not a PNG: ${relative}`);
      assert.equal(buffer.readUInt32BE(16), 128, `${relative} width must be 128`);
      assert.equal(buffer.readUInt32BE(20), 128, `${relative} height must be 128`);
      assert.equal(buffer[24], 8, `${relative} bit depth must be 8`);
      assert.equal(buffer[25], 6, `${relative} must be RGBA`);
      assert.equal(buffer[28], 0, `${relative} must not be interlaced`);
      assertTransparent(relative, buffer);
      const hash = createHash('sha256').update(buffer).digest('hex');
      const key = `${slug}/${sideFolder}`;
      if (!seenHashes.has(key)) seenHashes.set(key, new Map());
      assert.ok(
        !seenHashes.get(key).has(hash),
        `${style.id} repeats artwork from ${seenHashes.get(key).get(hash)} for ${key}`,
      );
      seenHashes.get(key).set(hash, style.id);
      checkedPngs += 1;
    }
  }
}

// Default pieces: 48 types for each side, RGBA and transparent background.
assert.ok(meta.original && meta.original.id === 'supplied', 'original collection must be the default');
assert.equal(meta.original.assetBase, './pieces', 'default pieces must use the pieces folder');
assert.equal(meta.original.preview, './piece-skins/previews/default.png', 'default preview path must match');
assert.ok(existsSync(resolve(root, 'piece-skins/previews/default.png')), 'default preview is missing');
assert.equal(meta.original.pieces.length, 48, 'original collection must include all 48 piece types');
for (const slug of meta.pieceSlugs) {
  for (const [sideFolder, prefix] of [['White', 'white'], ['Black', 'black']]) {
    const relative = `pieces/${sideFolder}/${prefix}-${slug}.png`;
    const buffer = readFileSync(resolve(root, relative));
    assert.equal(buffer.toString('hex', 0, 8), '89504e470d0a1a0a', `not a PNG: ${relative}`);
    assert.equal(buffer.readUInt32BE(16), 128, `${relative} width must be 128`);
    assert.equal(buffer.readUInt32BE(20), 128, `${relative} height must be 128`);
    assert.equal(buffer[25], 6, `${relative} must be RGBA`);
    assertTransparent(relative, buffer);
    checkedPngs += 1;
  }
}

function assertTransparent(relative, buffer) {
  let offset = 8;
  const idat = [];
  let width = 0;
  let height = 0;
  let colorType = 0;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (type === 'IHDR') {
      width = buffer.readUInt32BE(offset + 8);
      height = buffer.readUInt32BE(offset + 12);
      colorType = buffer[offset + 17];
    } else if (type === 'IDAT') {
      idat.push(buffer.subarray(offset + 8, offset + 8 + length));
    }
    offset += 12 + length;
  }
  if (colorType !== 6) return;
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
  let transparent = 0;
  let opaque = 0;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] === 0) transparent += 1;
    else if (pixels[index] > 200) opaque += 1;
  }
  assert.ok(transparent > 0, `${relative} must have a transparent background`);
  assert.ok(opaque > 0, `${relative} must contain solid artwork`);
}

// Every board theme must be selectable, styled in CSS, and backed by a light/dark texture pair.
assert.equal(new Set(visualThemes.map((theme) => theme.id)).size, 50, 'board theme ids must be unique');
for (const theme of visualThemes) {
  assert.ok(theme.id && theme.name && theme.category, `board theme ${theme.id} is missing a name or category`);
  assert.ok(/^#[0-9a-fA-F]{6}$/.test(theme.light), `${theme.id} light colour is invalid`);
  assert.ok(/^#[0-9a-fA-F]{6}$/.test(theme.dark), `${theme.id} dark colour is invalid`);
  assert.ok(css.includes(`body[data-board-theme="${theme.id}"] .square.light`), `${theme.id} is missing light-square CSS`);
  assert.ok(css.includes(`body[data-board-theme="${theme.id}"] .square.dark`), `${theme.id} is missing dark-square CSS`);
  for (const shade of ['light', 'dark']) {
    const file = `board-themes/${theme.id}-${shade}.png`;
    assert.ok(existsSync(resolve(root, file)), `missing board texture: ${file}`);
  }
}

// Piece skins must stay independent from board themes.
assert.deepEqual(Object.keys(meta.autoMap || {}), [], 'piece skins must not auto-map to board themes');
for (const style of meta.collections) {
  assert.deepEqual([...(style.matchThemes || [])], [], `${style.id} must not be tied to board themes`);
}

console.log('Piece and board theme verification passed:');
console.log(`- 50 independent piece skins checked (${meta.collections.length} collections)`);
console.log(`- ${checkedPngs} PNG files checked: 128x128, RGBA, transparent background (skins, previews, default pieces)`);
console.log('- 50 board themes checked: unique ids, CSS rules, and light/dark texture pairs');
console.log('- Skin artwork hashes are unique (48 piece types x 2 sides) and separate from board themes');
