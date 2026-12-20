import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pathname === '/') pathname = '/index.html';
  const file = join(dist, pathname);
  if (!existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const port = server.address().port;
const profileDir = resolve(root, `scripts/.tmp-chrome-bot-${Date.now()}`);
const debugPort = 9340 + Math.floor(Math.random() * 30);
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1500,1300',
  `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profileDir}`, `http://127.0.0.1:${port}/`,
], { stdio: 'ignore' });
const wait = (ms) => new Promise((resolveWait) => setTimeout(resolveWait, ms));
let target;
for (let attempt = 0; attempt < 60; attempt += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
    target = list.find((entry) => entry.type === 'page');
    if (target) break;
  } catch { /* waiting for Chrome */ }
  await wait(250);
}
if (!target) throw new Error('No Chrome target');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolveOpen) => ws.once('open', resolveOpen));
let messageId = 0;
const pending = new Map();
const consoleErrors = [];
ws.on('message', (raw) => {
  const message = JSON.parse(raw);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
  if (message.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(message.params?.exceptionDetails?.text || 'Runtime exception');
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
    const text = (message.params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ');
    if (text && !/favicon|Failed to load resource/.test(text)) consoleErrors.push(text);
  }
});
const send = (method, params = {}) => new Promise((resolveSend) => {
  const id = ++messageId;
  pending.set(id, resolveSend);
  ws.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (response.result?.exceptionDetails) {
    throw new Error(response.result.exceptionDetails.exception?.description || response.result.exceptionDetails.text || 'Evaluation failed');
  }
  return response.result?.result?.value;
}
async function dismissDialogs() {
  await evaluate(`(() => {
    document.querySelector('#announcement-popup-dismiss')?.click();
    document.querySelector('#announcement-popup-dialog')?.close?.();
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close?.());
  })()`);
  await wait(100);
}
async function waitFor(expression, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evaluate(expression)) return true;
    await wait(150);
  }
  return false;
}
await send('Page.enable');
await send('Runtime.enable');
await wait(1800);
await dismissDialogs();

const checks = [];
function check(name, pass, detail = '') {
  checks.push({ name, pass: Boolean(pass), detail });
  if (!pass) console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
}

// 1. Stockfish normal chess game registers automatically.
const first = await evaluate(`(async () => {
  activateChessType('normal-chess');
  difficultySelect.value = 'pip';
  difficultySelect.dispatchEvent(new Event('change'));
  startNewGame();
  await new Promise((r) => setTimeout(r, 120));
  const session = botGameSessions.find((entry) => entry.id === activeBotSessionId);
  return {
    id: activeBotSessionId,
    session: session ? { opponentId: session.opponentId, opponentName: session.opponentName, chessType: session.chessType, source: session.source, status: session.status, fen: session.currentFen, moves: session.moves.length } : null,
    activeIds: activeBotGameCards().map((entry) => entry.id),
  };
})()`);
check('Stockfish game registers automatically', Boolean(first.id && first.session?.source === 'bot' && first.session.status === 'active'), JSON.stringify(first));
check('Normal Chess against Stockfish uses selected opponent', first.session?.opponentId === 'pip' && first.session?.chessType === 'normal-chess', JSON.stringify(first.session));

const movedFirst = await evaluate(`(async () => {
  playMove('e2', 'e4');
  const ok = await new Promise((resolve) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if ((!aiThinking && game.turn() === playerColor) || Date.now() - start > 28000) {
        clearInterval(timer);
        resolve(!aiThinking);
      }
    }, 100);
  });
  return {
    ok,
    fen: game.fen(),
    moves: game.history().length,
    saved: botGameSessions.find((entry) => entry.id === activeBotSessionId)?.currentFen,
    savedMoves: botGameSessions.find((entry) => entry.id === activeBotSessionId)?.moves?.length,
  };
})()`);
check('Moves persist after human and Stockfish replies', movedFirst.ok && movedFirst.saved === movedFirst.fen && movedFirst.savedMoves === movedFirst.moves && movedFirst.moves >= 2, JSON.stringify(movedFirst));

const firstSnapshot = movedFirst;

// 2. Start Taffy and Morrow games without overwriting the Stockfish game.
const second = await evaluate(`(async () => {
  difficultySelect.value = 'taffy';
  difficultySelect.dispatchEvent(new Event('change'));
  activateChessType('war-vanguard');
  startNewGame();
  await new Promise((r) => setTimeout(r, 100));
  playMove('e3', 'e4');
  await new Promise((r) => setTimeout(r, 120));
  const taffy = botGameSessions.find((entry) => entry.id === activeBotSessionId);
  return {
    id: activeBotSessionId,
    opponentId: taffy?.opponentId,
    personality: taffy?.botPersonality?.personality?.temperament || '',
    fen: taffy?.currentFen,
    moves: taffy?.moves?.length,
  };
})()`);
check('Cat bot Taffy game registers with personality', Boolean(second.id && second.opponentId === 'taffy' && second.personality), JSON.stringify(second));

const third = await evaluate(`(async () => {
  difficultySelect.value = 'morrow';
  difficultySelect.dispatchEvent(new Event('change'));
  activateChessType('war-battalion');
  startNewGame();
  await new Promise((r) => setTimeout(r, 100));
  playMove('e4', 'e5');
  await new Promise((r) => setTimeout(r, 120));
  const morrow = botGameSessions.find((entry) => entry.id === activeBotSessionId);
  return {
    id: activeBotSessionId,
    opponentId: morrow?.opponentId,
    personality: morrow?.botPersonality?.personality?.temperament || '',
    fen: morrow?.currentFen,
    moves: morrow?.moves?.length,
    activeCount: activeBotGameCards().length,
    allIds: activeBotGameCards().map((entry) => entry.id),
    firstStill: botGameSessions.find((entry) => entry.id === ${JSON.stringify(first.id)})?.currentFen,
  };
})()`);
check('Morrow game registers and first Stockfish game remains intact', Boolean(third.id && third.opponentId === 'morrow' && third.firstStill === firstSnapshot.fen && third.activeCount >= 3), JSON.stringify({ ...third, allIds: third.allIds.length }));
check('Three simultaneous bot games have separate IDs', new Set([first.id, second.id, third.id]).size === 3 && third.allIds.includes(first.id) && third.allIds.includes(second.id) && third.allIds.includes(third.id), JSON.stringify(third.allIds));

// Cancel the pending Morrow search before leaving so switching is clean.
await evaluate(`cancelBotTurn(); gameResult = false; true`);

// 3. Refresh the browser and confirm all three sessions persist in IndexedDB.
await send('Page.reload');
await wait(1800);
await dismissDialogs();
const afterReload = await evaluate(`(async () => {
  await new Promise((r) => setTimeout(r, 500));
  const ids = botGameSessions.map((entry) => entry.id);
  return {
    ids,
    first: botGameSessions.find((entry) => entry.id === ${JSON.stringify(first.id)}) || null,
    second: botGameSessions.find((entry) => entry.id === ${JSON.stringify(second.id)}) || null,
    third: botGameSessions.find((entry) => entry.id === ${JSON.stringify(third.id)}) || null,
    activeCount: activeBotGameCards().length,
    autoCreatedBlank: activeBotSessionId,
  };
})()`);
check('All three bot games survive a browser refresh', afterReload.ids.includes(first.id) && afterReload.ids.includes(second.id) && afterReload.ids.includes(third.id), JSON.stringify({ count: afterReload.ids.length, activeCount: afterReload.activeCount }));
check('Refresh does not create a duplicate blank bot game', !afterReload.autoCreatedBlank, String(afterReload.autoCreatedBlank));
check('Saved positions and moves survive refresh', afterReload.first?.currentFen === firstSnapshot.fen && afterReload.first?.moves?.length === firstSnapshot.moves && afterReload.second?.currentFen === second.fen && afterReload.third?.currentFen === third.fen, JSON.stringify({ firstMoves: afterReload.first?.moves?.length, secondFen: afterReload.second?.currentFen === second.fen }));

// 4. Resume each saved game and verify exact state.
const resumeChecks = await evaluate(`(async () => {
  const results = [];
  const ids = [${JSON.stringify(first.id)}, ${JSON.stringify(second.id)}, ${JSON.stringify(third.id)}];
  for (const id of ids) {
    const saved = botGameSessions.find((entry) => entry.id === id);
    await resumeBotGame(saved);
    await new Promise((r) => setTimeout(r, 100));
    results.push({
      id,
      expectedFen: saved.currentFen,
      actualFen: game.fen(),
      expectedMoves: saved.moves.length,
      actualMoves: game.history().length,
      opponent: difficultySelect.value,
      playerColor,
      boardSize: activeBoardSize,
      title: currentGameTypeLabel(),
      currentSession: activeBotSessionId,
    });
  }
  return results;
})()`);
for (const result of resumeChecks) {
  const expectedOpponent = result.id === first.id ? 'pip' : result.id === second.id ? 'taffy' : 'morrow';
  check(`Resume ${expectedOpponent} exact FEN`, result.actualFen === result.expectedFen, JSON.stringify(result));
  check(`Resume ${expectedOpponent} exact move history`, result.actualMoves === result.expectedMoves, JSON.stringify(result));
  check(`Resume ${expectedOpponent} selected opponent`, result.opponent === expectedOpponent, JSON.stringify(result));
}
const catResume = resumeChecks.find((result) => result.id === second.id);
check('Resume cat game keeps original personality and board size', catResume?.opponent === 'taffy' && catResume?.boardSize === 12 && await evaluate(`botGameSessions.find((entry) => entry.id === ${JSON.stringify(second.id)})?.botPersonality?.id === 'taffy'`), JSON.stringify(catResume));
await evaluate(`cancelBotTurn(); true`);

// 5. All nine cat opponents auto-register.
const catIds = ['taffy', 'pebble', 'inkwell', 'grumble', 'riffraff', 'bramble', 'regal', 'nocturne', 'morrow'];
const catResults = await evaluate(`(async () => {
  const ids = ${JSON.stringify(catIds)};
  const results = [];
  for (const id of ids) {
    difficultySelect.value = id;
    difficultySelect.dispatchEvent(new Event('change'));
    activateChessType('normal-chess');
    startNewGame();
    await new Promise((r) => setTimeout(r, 40));
    const active = botGameSessions.find((entry) => entry.id === activeBotSessionId);
    results.push({ id, registered: Boolean(active && active.opponentId === id && active.opponentType === 'cat-bot'), personality: Boolean(active?.botPersonality?.personality) });
    cancelBotTurn();
  }
  return results;
})()`);
check('All nine cat opponents register automatically', catResults.length === 9 && catResults.every((entry) => entry.registered && entry.personality), JSON.stringify(catResults));

// 6. Complete a bot game and confirm it moves to History with Review Game.
const completed = await evaluate(`(async () => {
  difficultySelect.value = 'taffy';
  difficultySelect.dispatchEvent(new Event('change'));
  activateChessType('normal-chess');
  startNewGame();
  const id = activeBotSessionId;
  playMove('d2', 'd4');
  await new Promise((r) => setTimeout(r, 120));
  document.querySelector('#resign').click();
  document.querySelector('#resign-confirm').click();
  await new Promise((r) => setTimeout(r, 200));
  const record = botGameSessions.find((entry) => entry.id === id);
  openMyGamesPage('history');
  myGamesFilter = 'bot';
  renderMyGamesPage();
  const cards = [...document.querySelectorAll('#my-games-list .my-game-card')];
  const review = [...document.querySelectorAll('#my-games-list button')].some((button) => button.textContent.includes('Review Game'));
  return {
    id,
    status: record?.status,
    playerResult: record?.playerResult,
    termination: record?.termination,
    inActive: activeBotGameCards().some((entry) => entry.id === id),
    inHistory: completedBotGameCards().some((entry) => entry.id === id),
    cardCount: cards.length,
    review,
    tabCount: document.querySelector('#my-games-count-history')?.textContent,
    filterBotCount: document.querySelector('#my-games-filter-count-bot')?.textContent,
  };
})()`);
check('Completed bot game moves from Active to History', completed.status === 'completed' && completed.playerResult === 'loss' && completed.termination === 'resignation' && !completed.inActive && completed.inHistory, JSON.stringify(completed));
check('History VS Bot filter shows Review Game', completed.review && completed.cardCount >= 1, JSON.stringify(completed));
const reviewOpened = await evaluate(`(async () => {
  document.querySelector('#history-replay-close')?.click();
  openMyGamesPage('history');
  myGamesFilter = 'bot';
  renderMyGamesPage();
  const button = [...document.querySelectorAll('#my-games-list button')].find((item) => item.textContent.includes('Review Game'));
  button?.click();
  await new Promise((r) => setTimeout(r, 100));
  return { open: !document.querySelector('#history-replay')?.hidden, error: document.querySelector('#history-replay-error')?.textContent || '' };
})()`);
check('Review Game opens bot history replay', reviewOpened.open && !reviewOpened.error, JSON.stringify(reviewOpened));

// 7. Active and History counts include both sources and filters stay correct.
const interfaceState = await evaluate(`(async () => {
  openMyGamesPage('active');
  myGamesFilter = 'all';
  renderMyGamesPage();
  const botOnly = (() => { myGamesFilter = 'bot'; renderMyGamesPage(); return document.querySelector('#my-games-list')?.textContent || ''; })();
  myGamesFilter = 'online'; renderMyGamesPage();
  const onlineText = document.querySelector('#my-games-list')?.textContent || '';
  myGamesFilter = 'all'; renderMyGamesPage();
  return {
    activeTotal: document.querySelector('#my-games-count-active')?.textContent,
    botActive: document.querySelector('#my-games-filter-count-bot')?.textContent,
    onlineActive: document.querySelector('#my-games-filter-count-online')?.textContent,
    botOnlyHasBot: /Taffy|Morrow|Pip|VS Bot/.test(botOnly),
    onlineText,
    filtersVisible: !document.querySelector('#my-games-filters')?.hidden,
    historyTotal: document.querySelector('#my-games-count-history')?.textContent,
    badge: document.querySelector('#my-games-badge')?.textContent,
  };
})()`);
check('Active tab shows bot games under VS Bot filter', interfaceState.filtersVisible && interfaceState.botOnlyHasBot && Number(interfaceState.botActive) >= 9, JSON.stringify(interfaceState));
check('Online filter is separate from bot games', !/VS Bot/.test(interfaceState.onlineText), JSON.stringify(interfaceState.onlineText));

check('No runtime errors were logged', consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 8)));
await evaluate(`(async () => { closeHistoryReplay?.(); document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close?.()); document.querySelector('#game-over-dock').hidden = true; openMyGamesPage('active'); myGamesFilter = 'all'; renderMyGamesPage(); window.scrollTo(0, 0); return true; })()`);
await wait(150);
const screenshot = await send('Page.captureScreenshot', { format: 'png' });
if (screenshot.result?.data) writeFileSync(resolve(root, 'assets/my-games-bot-sessions.png'), Buffer.from(screenshot.result.data, 'base64'));
console.log(JSON.stringify({ ok: checks.every((entry) => entry.pass), checks }, null, 2));
ws.close();
chrome.kill();
server.close();
await new Promise((resolveExit) => {
  if (chrome.exitCode !== null) resolveExit();
  else {
    chrome.once('exit', resolveExit);
    setTimeout(resolveExit, 2000);
  }
});
await wait(250);
for (let attempt = 0; attempt < 4; attempt += 1) {
  try { rmSync(profileDir, { recursive: true, force: true }); break; } catch { await wait(300); }
}
process.exit(checks.every((entry) => entry.pass) ? 0 : 1);
