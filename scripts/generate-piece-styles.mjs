// Build the original vector piece collections, preview posters, and inventory.
// Usage:
//   node scripts/generate-piece-styles.mjs
//   node scripts/generate-piece-styles.mjs --styles=staunton-heritage,arcade-8bit --no-posters
//   node scripts/generate-piece-styles.mjs --posters-only
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4190;
const DEBUG_PORT = 9350;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

await import(pathToFileURL(resolve(root, 'src/piece-styles.js')).href);
const catalogMeta = globalThis.OpenboardPieceStyles;
if (!catalogMeta) throw new Error('Could not load src/piece-styles.js');

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : '';
};
const newCollections = catalogMeta.collections.filter((style) => style.source === 'new-vector');
const wanted = option('styles') ? new Set(option('styles').split(',').filter(Boolean)) : null;
const stylesToBuild = wanted ? newCollections.filter((style) => wanted.has(style.id)) : newCollections;
const postersOnly = flag('posters-only');
const noPosters = flag('no-posters');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/') {
      response.writeHead(302, { Location: '/scripts/piece-art.html' }).end();
      return;
    }
    const file = normalize(resolve(root, `.${pathname}`));
    if (!file.startsWith(root)) {
      response.writeHead(403).end();
      return;
    }
    if (!existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(response);
  } catch (error) {
    response.writeHead(500).end(String(error));
  }
});
await new Promise((done) => server.listen(PORT, '127.0.0.1', done));

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const chromePath = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chromePath) throw new Error('Chrome or Edge was not found. Set CHROME_PATH to the browser executable.');

const profile = await mkdtemp(join(tmpdir(), 'openboard-piece-art-'));
const chrome = spawn(chromePath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
  '--window-size=900,600', `http://127.0.0.1:${PORT}/scripts/piece-art.html`,
], { stdio: 'ignore' });

let page = null;
for (let attempt = 0; attempt < 80 && !page; attempt += 1) {
  await sleep(250);
  try {
    const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
    page = list.find((entry) => entry.type === 'page' && entry.webSocketDebuggerUrl);
  } catch { page = null; }
}
if (!page) {
  chrome.kill();
  server.close();
  throw new Error('Could not connect to headless Chrome.');
}
const socket = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((done, fail) => { socket.once('open', done); socket.once('error', fail); });
let nextId = 1;
const pending = new Map();
socket.on('message', (raw) => {
  const message = JSON.parse(raw.toString());
  if (!message.id || !pending.has(message.id)) return;
  const { resolve: finish, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(JSON.stringify(message.error)));
  else finish(message.result);
});
function send(method, params = {}) {
  const id = nextId;
  nextId += 1;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((finish, reject) => pending.set(id, { resolve: finish, reject }));
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}
await send('Runtime.enable');
for (let attempt = 0; attempt < 60; attempt += 1) {
  if (await evaluate('Boolean(window.__ready && document.readyState === "complete")')) break;
  await sleep(200);
}

function dataUrlToBuffer(dataUrl) {
  const base64 = String(dataUrl).replace(/^data:image\/png;base64,/, '');
  return Buffer.from(base64, 'base64');
}

let generatedFiles = 0;
try {
  if (!postersOnly) {
    for (const style of stylesToBuild) {
      const started = Date.now();
      for (const [sideName, folder, prefix] of [['w', 'White', 'white'], ['b', 'Black', 'black']]) {
        const dir = resolve(root, 'piece-styles', style.id, folder);
        await mkdir(dir, { recursive: true });
        for (let start = 0; start < catalogMeta.pieceSlugs.length; start += 12) {
          const batch = catalogMeta.pieceSlugs.slice(start, start + 12);
          const dataUrls = await evaluate(`window.__renderPieces(${JSON.stringify(style.id)}, ${JSON.stringify(sideName)}, ${JSON.stringify(batch)})`);
          for (let i = 0; i < batch.length; i += 1) {
            await writeFile(resolve(dir, `${prefix}-${batch[i]}.png`), dataUrlToBuffer(dataUrls[i]));
            generatedFiles += 1;
          }
        }
      }
      console.log(`built ${style.id}: 96 PNGs in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    }
  }

  if (!noPosters) {
    const previewDir = resolve(root, 'piece-styles', 'previews');
    await mkdir(previewDir, { recursive: true });
    const posters = [{ id: 'supplied', name: catalogMeta.original.name }, ...catalogMeta.collections];
    for (const style of posters) {
      const dataUrl = await evaluate(`window.__renderPoster(${JSON.stringify(style.id)})`);
      await writeFile(resolve(previewDir, `${style.id}.png`), dataUrlToBuffer(dataUrl));
    }
    console.log(`built ${posters.length} preview posters`);

    const assetPath = (style, slug) => {
      const base = String(style.assetBase || (style.id === 'supplied' ? './pieces' : `./piece-styles/${style.id}`)).replace(/^\.\//, '');
      return {
        w: `${base}/White/white-${slug}.png`,
        b: `${base}/Black/black-${slug}.png`,
      };
    };
    const inventoryEntry = (style) => {
      const assets = {};
      for (const slug of style.pieces) assets[slug] = assetPath(style, slug);
      return {
        id: style.id,
        name: style.name,
        category: style.category,
        description: style.description,
        kind: style.kind,
        source: style.source,
        pieces_count: style.pieces.length,
        pairs_count: style.pieces.length,
        png_count: style.pieces.length * 2,
        complete: style.kind === 'complete',
        preview: style.preview,
        matching_board_themes: style.matchThemes || [],
        assets,
      };
    };
    const collections = catalogMeta.collections.map(inventoryEntry);
    const originalEntry = {
      id: 'supplied',
      name: catalogMeta.original.name,
      category: 'original',
      description: catalogMeta.original.description,
      kind: 'complete',
      source: 'original',
      pieces_count: catalogMeta.pieceSlugs.length,
      pairs_count: catalogMeta.pieceSlugs.length,
      png_count: catalogMeta.pieceSlugs.length * 2,
      complete: true,
      preview: catalogMeta.original.preview,
      matching_board_themes: [],
      assets: Object.fromEntries(catalogMeta.pieceSlugs.map((slug) => [slug, assetPath(catalogMeta.original, slug)])),
    };
    const newComplete = collections.filter((c) => c.source === 'new-vector' && c.complete);
    const completeCollections = collections.filter((c) => c.complete);
    const catalog = {
      version: 2,
      generated_by: 'scripts/generate-piece-styles.mjs',
      note: 'Every complete collection has 48 piece types in both White and Black. The partial illustrated subset keeps original art as fallback for its other piece types.',
      asset_format: { width: 128, height: 128, format: 'PNG', color_mode: 'RGBA', background: 'transparent' },
      piece_type_count: catalogMeta.pieceSlugs.length,
      piece_slugs: catalogMeta.pieceSlugs,
      core_preview_pieces: catalogMeta.coreSlugs,
      categories: catalogMeta.categories,
      board_theme_to_collection: catalogMeta.autoMap,
      original_collection: originalEntry,
      collections,
      summary: {
        total_collections: collections.length + 1,
        complete_collections: completeCollections.length + 1,
        new_complete_collections: newComplete.length,
        partial_collections: collections.filter((c) => !c.complete).length,
        new_piece_pngs: newComplete.reduce((sum, c) => sum + c.png_count, 0),
        total_piece_pngs: completeCollections.reduce((sum, c) => sum + c.png_count, 0) + originalEntry.png_count
          + collections.filter((c) => !c.complete).reduce((sum, c) => sum + c.png_count, 0),
        preview_posters: posters.length,
      },
    };
    await writeFile(resolve(root, 'piece-styles', 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
    console.log(`wrote catalog.json: ${catalog.summary.total_collections} collections, ${catalog.summary.new_complete_collections} new complete, ${catalog.summary.total_piece_pngs} piece PNGs total`);
  }

  console.log(`done (${generatedFiles} new piece PNGs written)`);
} finally {
  socket.close();
  chrome.kill();
  server.close();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
