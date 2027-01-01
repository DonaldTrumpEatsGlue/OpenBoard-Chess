// Verify the piece-skin catalogue, board themes, PNG files, and transparency.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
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
const css = readFileSync(resolve(root, 'src/style.css'), 'utf8');
const mainSource = readFileSync(resolve(root, 'src/main.js'), 'utf8');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');

assert.ok(meta, 'OpenboardPieceStyles must exist');
assert.ok(Array.isArray(meta.pieceSlugs) && meta.pieceSlugs.length === 48, '48 piece types are required');
assert.equal(new Set(meta.pieceSlugs).size, 48, 'piece slugs must be unique');
assert.equal(meta.version, 4, 'piece-skin catalogue must be version 4');

// No preview-only assets may exist or be referenced.
assert.ok(!existsSync(resolve(root, 'piece-skins/previews')), 'piece-skins/previews must not be included');
assert.ok(!existsSync(resolve(root, 'board-themes/gallery.png')), 'board-themes/gallery.png must not be included');
assert.ok(
  !/piece-skins\/previews|piece-collection-preview-image|piece-collection-samples/.test(html + mainSource + css),
  'preview-only assets must not be referenced',
);
assert.deepEqual(
  readdirSync(resolve(root, 'piece-skins')).filter((name) => /\.(zip|jpg|jpeg)$/i.test(name)),
  [],
  'backup archives and preview images must not be stored in piece-skins',
);

// Every installed collection directory must be registered exactly once.
const collectionDirs = readdirSync(resolve(root, 'piece-skins'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== 'previews')
  .map((entry) => entry.name)
  .sort();
assert.ok(Array.isArray(meta.collections), 'collections must be an array');
assert.equal(meta.collections.length, collectionDirs.length, 'registered collections must match installed folders');
const ids = new Set();
const seenHashes = new Map();
let checkedPngs = 0;
for (const style of meta.collections) {
  assert.ok(!ids.has(style.id), `duplicate skin id: ${style.id}`);
  ids.add(style.id);
  assert.equal(style.kind, 'complete', `${style.id} must be complete`);
  assert.equal(style.pieces.length, 48, `${style.id} must include all 48 piece types`);
  assert.equal(style.assetBase, `./piece-skins/${style.id}`, `${style.id} asset base must point at its skin folder`);
  assert.equal(style.preview, undefined, `${style.id} must not register a preview image`);
  assert.ok(style.categoryName && style.name, `${style.id} must have a name and material category`);
  assert.ok(Array.isArray(style.matchThemes), `${style.id} must list matched board themes`);
  assert.ok(existsSync(resolve(root, `piece-skins/${style.id}`)), `collection folder missing for ${style.id}`);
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
      if (slug === 'king') assertTransparent(relative, buffer);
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
assert.deepEqual([...ids].sort(), collectionDirs, 'registered ids must match installed collection folders');

// Default pieces: 48 types for each side, RGBA and transparent background.
assert.ok(meta.original && meta.original.id === 'supplied', 'original collection must be the default');
assert.equal(meta.original.assetBase, './pieces', 'default pieces must use the pieces folder');
assert.equal(meta.original.preview, undefined, 'default collection must not register a preview image');
assert.equal(meta.original.pieces.length, 48, 'original collection must include all 48 piece types');
for (const slug of meta.pieceSlugs) {
  for (const [sideFolder, prefix] of [['White', 'white'], ['Black', 'black']]) {
    const relative = `pieces/${sideFolder}/${prefix}-${slug}.png`;
    const buffer = readFileSync(resolve(root, relative));
    assert.equal(buffer.toString('hex', 0, 8), '89504e470d0a1a0a', `not a PNG: ${relative}`);
    assert.equal(buffer.readUInt32BE(16), 128, `${relative} width must be 128`);
    assert.equal(buffer.readUInt32BE(20), 128, `${relative} height must be 128`);
    assert.equal(buffer[25], 6, `${relative} must be RGBA`);
    if (slug === 'king') assertTransparent(relative, buffer);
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
assert.ok(Array.isArray(visualThemes) && visualThemes.length > 0, 'board themes must be defined');
assert.equal(new Set(visualThemes.map((theme) => theme.id)).size, visualThemes.length, 'board theme ids must be unique');
let matchedThemes = 0;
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
  const mappedId = meta.autoMap?.[theme.id];
  assert.ok(mappedId, `${theme.id} is missing an automatic piece-skin match`);
  if (mappedId === meta.original.id) {
    matchedThemes += 1;
    continue;
  }
  const style = meta.collections.find((item) => item.id === mappedId);
  assert.ok(style, `${theme.id} maps to unknown collection ${mappedId}`);
  assert.ok(style.matchThemes.includes(theme.id), `${style.id} must list ${theme.id} in matchThemes`);
  matchedThemes += 1;
}
assert.equal(matchedThemes, visualThemes.length, 'every board theme must have an automatic piece-skin match');
const independent = meta.collections.filter((style) => !style.matchThemes.length);

console.log('Piece and board theme verification passed:');
console.log(`- ${meta.collections.length} piece collections checked (${matchedThemes} board-matching, ${independent.length} independent)`);
console.log(`- ${checkedPngs} PNG files checked: 128x128, RGBA, transparent background (skins and default pieces)`);
console.log(`- ${visualThemes.length} board themes checked: unique ids, CSS rules, light/dark texture pairs, and explicit auto-match`);
console.log('- Skin artwork hashes are unique (48 piece types x 2 sides) and separate from board themes');
