import { readdir, mkdir, copyFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'custom_chess_pieces_trimmed');
const target = resolve(root, 'pieces/presets');

const files = (await readdir(source)).filter((name) => name.endsWith('.png')).sort();
const sides = new Map();

for (const file of files) {
  const match = /^\d+_(.+)_(black|white)\.png$/.exec(file);
  if (!match) {
    console.log('SKIP', file);
    continue;
  }
  const [, slug, side] = match;
  if (!sides.has(slug)) sides.set(slug, {});
  sides.get(slug)[side] = file;
}

await mkdir(target, { recursive: true });
const missing = [];
let copied = 0;
for (const [slug, entry] of sides) {
  for (const side of ['w', 'b']) {
    const key = side === 'w' ? 'white' : 'black';
    if (!entry[key]) {
      missing.push({ slug, side });
      continue;
    }
    await copyFile(resolve(source, entry[key]), resolve(target, `${key}-${slug}.png`));
    copied += 1;
  }
}

console.log(JSON.stringify({
  designs: sides.size,
  copied,
  missing: missing.map(({ slug, side }) => `${slug}:${side}`),
}, null, 2));
