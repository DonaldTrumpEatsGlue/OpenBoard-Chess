import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(root, 'pieces/presets');
const PORT = 4180;
const DEBUG_PORT = 9340;

// Slugs that only ship one side of artwork in the supplied archive.
const pairs = [
  ['black-witch.png', 'white-witch.png'],
  ['white-halberdier.png', 'black-halberdier.png'],
  ['white-astral_globe.png', 'black-astral_globe.png'],
  ['white-archer.png', 'black-archer.png'],
  ['black-noble.png', 'white-noble.png'],
  ['white-angel.png', 'black-angel.png'],
];

const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const file = resolve(target, `.${path}`);
  try { await readFile(file); } catch { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'Content-Type': 'image/png' });
  createReadStream(file).pipe(response);
});
await new Promise((done) => server.listen(PORT, '127.0.0.1', done));

const profile = await mkdtemp(join(tmpdir(), 'openboard-recolor-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${profile}`, '--window-size=400,400',
  `http://127.0.0.1:${PORT}/white-archer.png`,
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let page = null;
for (let attempt = 0; attempt < 60 && !page; attempt += 1) {
  await sleep(250);
  try {
    const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
    page = list.find((entry) => entry.type === 'page' && entry.webSocketDebuggerUrl);
  } catch { page = null; }
}
const socket = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((done) => socket.once('open', done));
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
  const id = nextId; nextId += 1;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((finish, reject) => pending.set(id, { resolve: finish, reject }));
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
await send('Runtime.enable');
await sleep(800);

for (const [from, to] of pairs) {
  const dataUrl = await evaluate(`(async () => {
    const response = await fetch('/${from}');
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    const dark = [26, 29, 35];
    const light = [236, 228, 212];
    for (let index = 0; index < data.length; index += 4) {
      if (data[index + 3] === 0) continue;
      const luminance = (0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2]) / 255;
      const t = 1 - luminance;
      for (let channel = 0; channel < 3; channel += 1) {
        data[index + channel] = Math.round(dark[channel] + (light[channel] - dark[channel]) * t);
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  })()`);
  const base64 = String(dataUrl).replace(/^data:image\/png;base64,/, '');
  await writeFile(resolve(target, to), Buffer.from(base64, 'base64'));
  console.log('created', to, 'from', from);
}

socket.close();
chrome.kill();
server.close();
await rm(profile, { recursive: true, force: true }).catch(() => {});
