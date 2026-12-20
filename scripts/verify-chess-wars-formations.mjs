import http from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.json':'application/json', '.svg':'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const file = join(dist, p);
  if (!existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404).end('no'); return; }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const previewDir = resolve(root, 'assets/chess-wars-formations');
mkdirSync(previewDir, { recursive: true });
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1600,1400', '--remote-debugging-port=9334', `--user-data-dir=${resolve(root, 'scripts/.tmp-chrome-formation')}`, `http://127.0.0.1:${port}/`], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50; i += 1) {
  try { const list = await (await fetch('http://127.0.0.1:9334/json')).json(); target = list.find((t) => t.type === 'page'); if (target) break; } catch {}
  await wait(250);
}
if (!target) throw new Error('No Chrome target');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.once('open', r));
let id = 0; const pending = new Map();
ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((resolve) => { const mid = ++id; pending.set(mid, resolve); ws.send(JSON.stringify({ id: mid, method, params })); });
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails));
  return res.result?.result?.value;
}
await send('Page.enable'); await send('Runtime.enable'); await wait(1800);
await evaluate(`(() => {
  document.querySelector('#announcement-popup-dismiss')?.click();
  document.querySelector('#announcement-popup-dialog')?.close?.();
  document.querySelector('#announcements-dialog')?.close?.();
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close?.());
})()`);
await wait(200);
const modes = {
  'war-skirmish': { size: 10, custom: 8, rows: [8], pawnRank: 3, centerGap: 4, total: 26 },
  'war-vanguard': { size: 12, custom: 12, rows: [12], pawnRank: 3, centerGap: 6, total: 32 },
  'war-battalion': { size: 14, custom: 16, rows: [14, 2], pawnRank: 4, centerGap: 6, total: 38 },
  'war-siege': { size: 16, custom: 24, rows: [16, 8], pawnRank: 4, centerGap: 8, total: 48 },
  'war-conquest': { size: 18, custom: 48, rows: [18, 18, 12], pawnRank: 5, centerGap: 8, total: 74 },
};
const report = {};
for (const [mode, exp] of Object.entries(modes)) {
  const validation = await evaluate(`(async () => {
    activateChessType('${mode}');
    startNewGame();
    await new Promise(r => setTimeout(r, 250));
    const exp = ${JSON.stringify(exp)};
    const army = chessWarsArmySetup('${mode}');
    const size = exp.size;
    const rows = army.fen.split(' ')[0].split('/');
    const board = rows.map(row => { const out = []; for (const token of row.match(/\\d+|[A-Za-z]/g) || []) { if (/^\\d+$/.test(token)) for (let i=0;i<Number(token);i++) out.push(''); else out.push(token); } return out; });
    const cell = (rank, col) => board[size - rank][col];
    const errs = [];
    const check = (ok, msg) => { if (!ok) errs.push(msg); };
    check(rows.length === size, 'row count');
    check(board.every(r => r.length === size), 'file count');
    const back = 'RNBQKBNR'; const bstart = Math.floor((size - 8) / 2);
    for (let c=0;c<size;c++) {
      const ew = c>=bstart && c<bstart+8 ? back[c-bstart] : '';
      const eb = ew.toLowerCase();
      check(cell(1,c) === ew, 'white back rank col '+c);
      check(cell(size,c) === eb, 'black back rank col '+c);
    }
    const blackPawnRank = size - exp.pawnRank + 1;
    for (let c=0;c<size;c++) {
      check(cell(exp.pawnRank,c) === 'P', 'white pawn col '+c);
      check(cell(blackPawnRank,c) === 'p', 'black pawn col '+c);
    }
    const ids = Object.entries(army.pieceIds);
    const parseSq = (sq) => { const m = /^([a-z]+)(\\d+)$/.exec(sq); return { col: m[1].charCodeAt(0)-97, rank: Number(m[2]) }; };
    const whiteCustomRows = exp.rows.map((_,i) => 2+i);
    const blackCustomRows = exp.rows.map((_,i) => size - 1 - i);
    for (const rank of whiteCustomRows) {
      const cols = ids.filter(([sq]) => parseSq(sq).rank === rank).map(([sq]) => parseSq(sq).col).sort((a,b)=>a-b);
      const idx = rank - 2; const expected = exp.rows[idx]; const start = Math.floor((size - expected)/2);
      check(cols.length === expected, 'white row '+rank+' count '+cols.length+' expected '+expected);
      check(cols.every((c,i) => c === (expected===size ? i : start+i)), 'white row '+rank+' columns not packed/centered');
      check(cols.every(c => cell(rank,c) !== ''), 'white row '+rank+' empty square in formation');
    }
    for (const rank of blackCustomRows) {
      const cols = ids.filter(([sq]) => parseSq(sq).rank === rank).map(([sq]) => parseSq(sq).col).sort((a,b)=>a-b);
      const idx = size - 1 - rank; const expected = exp.rows[idx]; const start = Math.floor((size - expected)/2);
      check(cols.length === expected, 'black row '+rank+' count '+cols.length+' expected '+expected);
      check(cols.every((c,i) => c === (expected===size ? i : start+i)), 'black row '+rank+' columns not packed/centered');
      check(cols.every(c => cell(rank,c) !== ''), 'black row '+rank+' empty square in formation');
    }
    const whiteIds = ids.filter(([sq]) => parseSq(sq).rank <= size/2);
    const blackIds = ids.filter(([sq]) => parseSq(sq).rank > size/2);
    check(whiteIds.length === exp.custom, 'white custom id count '+whiteIds.length+' expected '+exp.custom);
    check(blackIds.length === exp.custom, 'black custom id count '+blackIds.length+' expected '+exp.custom);
    const idMap = new Map(ids);
    for (const [sq, pid] of whiteIds) {
      const { col, rank } = parseSq(sq);
      const mirror = String.fromCharCode(97+col) + (size - rank + 1);
      check(idMap.get(mirror) === pid, 'mirror id mismatch '+sq+' -> '+mirror);
    }
    const roster = chessWarsSpecialRosterForMode(chessWarsModeById.get('${mode}'));
    const expectedSpecialIds = roster.map(slug => 'chaos-' + slug);
    for (let rowOffset = 0; rowOffset < exp.rows.length; rowOffset++) {
      const expectedIds = expectedSpecialIds.slice(rowOffset * size, (rowOffset + 1) * size);
      const rank = 2 + rowOffset;
      const whiteRowCols = ids.filter(([sq]) => parseSq(sq).rank === rank).map(([sq]) => parseSq(sq).col).sort((a,b)=>a-b);
      check(whiteRowCols.map(c => idMap.get(String.fromCharCode(97+c)+rank)).join(',') === expectedIds.join(','), 'white special order mismatch on rank '+rank);
      const blackRank = size - rank + 1;
      const blackRowCols = ids.filter(([sq]) => parseSq(sq).rank === blackRank).map(([sq]) => parseSq(sq).col).sort((a,b)=>a-b);
      check(blackRowCols.map(c => idMap.get(String.fromCharCode(97+c)+blackRank)).join(',') === expectedIds.join(','), 'black special order mismatch on rank '+blackRank);
    }
    check(army.formation.specialRows === exp.rows.length, 'specialRows mismatch');
    check(army.formation.specialRowSizes.join(',') === exp.rows.join(','), 'special row sizes mismatch');
    check(army.formation.pawnRank === exp.pawnRank, 'white pawn rank '+army.formation.pawnRank+' expected '+exp.pawnRank);
    check(army.formation.centerGap === exp.centerGap, 'center gap '+army.formation.centerGap+' expected '+exp.centerGap);
    const whiteTotal = board.flat().filter(p => p && p === p.toUpperCase()).length;
    const blackTotal = board.flat().filter(p => p && p === p.toLowerCase()).length;
    check(whiteTotal === exp.total, 'white total '+whiteTotal+' expected '+exp.total);
    check(blackTotal === exp.total, 'black total '+blackTotal+' expected '+exp.total);
    const lastWhiteCustom = 1 + exp.rows.length;
    for (let r = lastWhiteCustom+1; r < exp.pawnRank; r++) check(board[size-r].every(p => p === ''), 'white gap rank '+r+' not empty');
    const firstBlackCustom = size - exp.rows.length;
    for (let r = blackPawnRank+1; r < firstBlackCustom; r++) check(board[size-r].every(p => p === ''), 'black gap rank '+r+' not empty');
    let emptyCenter = 0;
    for (let r = exp.pawnRank+1; r < blackPawnRank; r++) { emptyCenter++; check(board[size-r].every(p => p === ''), 'central rank '+r+' not empty'); }
    check(emptyCenter === exp.centerGap, 'empty center rank count '+emptyCenter+' expected '+exp.centerGap);
    const domSquares = document.querySelectorAll('#board .square').length;
    const domPieces = document.querySelectorAll('#board .square img, #board .square .piece').length;
    const squareEls = [...document.querySelectorAll('#board .square')];
    const boardRect = document.querySelector('#board').getBoundingClientRect();
    const expectedSquare = boardRect.width / size;
    check(squareEls.every(sq => { const r = sq.getBoundingClientRect(); return Math.abs(r.width - expectedSquare) < 1 && Math.abs(r.height - expectedSquare) < 1; }), 'board squares are not equal grid cells');
    const pieceImages = [...document.querySelectorAll('#board .square > .piece-image')];
    check(pieceImages.length === exp.total * 2, 'piece image count '+pieceImages.length+' expected '+(exp.total*2));
    check(pieceImages.every(img => { const sr = img.closest('.square').getBoundingClientRect(); const r = img.getBoundingClientRect(); return Math.abs((r.left + r.width/2) - (sr.left + sr.width/2)) < 1 && Math.abs((r.top + r.height/2) - (sr.top + sr.height/2)) < 1; }), 'piece sprite is not centered in its square');
    check(game.fen() === army.fen, 'fresh game FEN differs from formation generator');
    check(domSquares === size*size, 'DOM square count '+domSquares);
    chessWarsArmyCache.delete('${mode}');
    const rebuilt = chessWarsArmySetup('${mode}');
    check(rebuilt.fen === army.fen && JSON.stringify(rebuilt.pieceIds) === JSON.stringify(army.pieceIds), 'formation is not deterministic across launches');
    return { mode: '${mode}', ok: errs.length === 0, errors: errs, fen: army.fen, formation: army.formation, domSquares, domPieces, currentType: currentChessType, gameFenMatches: game.fen() === army.fen };
  })()`);
  report[mode] = validation;
  const rect = await evaluate(`(() => { const b = document.querySelector('#board').getBoundingClientRect(); return { x: Math.max(0, b.left + window.scrollX - 6), y: Math.max(0, b.top + window.scrollY - 6), width: b.width + 12, height: b.height + 12 }; })()`);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...rect, scale: 1 } });
  if (shot.result?.data) writeFileSync(resolve(previewDir, `${mode.replace('war-', '')}.png`), Buffer.from(shot.result.data, 'base64'));
}
report['generator-8x8'] = await evaluate(`(() => {
  const specials = chessWarsPresetRanks.flat().slice(0, 8);
  const white = buildChessWarsFormation({ boardWidth: 8, boardHeight: 8, backRank: chessWarsBackRank, specialPieces: specials, pawnCount: 8, color: 'w', centerGap: 8 });
  const black = buildChessWarsFormation({ boardWidth: 8, boardHeight: 8, backRank: chessWarsBackRank, specialPieces: specials, pawnCount: 8, color: 'b', centerGap: 8 });
  const errs = [];
  const check = (ok, msg) => { if (!ok) errs.push(msg); };
  check(white.specialRows === 1, '8x8 specialRows');
  check(white.specialRowSizes.join(',') === '8', '8x8 full special row');
  check(white.pawnRank === 3 && white.blackPawnRank === 6, '8x8 pawn ranks');
  check(white.centerGap === 2, '8x8 center gap');
  for (let c = 0; c < 8; c += 1) check(white.placements.filter((p) => p.whiteRank === 2 && p.column === c).length === 1, '8x8 special col ' + c);
  for (let c = 0; c < 8; c += 1) check(white.placements.filter((p) => p.whiteRank === 3 && p.column === c).length === 1, '8x8 pawn col ' + c);
  for (const p of white.placements) {
    const mirror = black.placements.find((q) => q.slug === p.slug && q.column === p.column && q.rank === 8 - p.whiteRank + 1);
    check(Boolean(mirror), '8x8 mirror missing for ' + p.slug + '@' + p.column + ',' + p.whiteRank);
  }
  check(black.placements.length === white.placements.length, '8x8 mirror count');
  return { ok: errs.length === 0, errors: errs, boardWidth: 8, specialPieceCount: specials.length, specialRows: white.specialRows, specialRowSizes: white.specialRowSizes, pawnRank: white.pawnRank, blackPawnRank: white.blackPawnRank, centerGap: white.centerGap };
})()`);
console.log(JSON.stringify(report, null, 2));
ws.close(); chrome.kill(); server.close();
process.exit(Object.values(report).every((entry) => entry.ok) ? 0 : 1);
