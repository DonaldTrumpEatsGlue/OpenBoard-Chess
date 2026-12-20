import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const fakeRealtimeScript = `<script>
window.__fakeSockets = [];
window.WebSocket = class FakeWebSocket {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  constructor(url) {
    this.url = url; this.readyState = 0; this.listeners = {}; this.sent = [];
    window.__fakeSockets.push(this);
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.dispatch('close', {}); }
  dispatch(type, event) { for (const fn of this.listeners[type] || []) fn(event); }
  open() { this.readyState = 1; this.dispatch('open', {}); }
  emit(message) { this.dispatch('message', { data: JSON.stringify(message) }); }
};
</script>`;
const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pathname === '/') pathname = '/index.html';
  const file = join(dist, pathname);
  if (!existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404).end('not found'); return; }
  if (pathname === '/index.html') {
    let html = readFileSync(file, 'utf8');
    html = html.replace('<meta name="openboard-supabase-url" content="" />', '<meta name="openboard-supabase-url" content="https://test.supabase.co" />');
    html = html.replace('<meta name="openboard-supabase-anon-key" content="" />', '<meta name="openboard-supabase-anon-key" content="test-anon-key" />');
    html = html.replace('</head>', `${fakeRealtimeScript}</head>`);
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
    return;
  }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const port = server.address().port;
const profileDir = resolve(root, `scripts/.tmp-chrome-notify-${Date.now()}`);
const debugPort = 9380 + Math.floor(Math.random() * 30);
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1400,1100',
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
await send('Page.enable');
await send('Runtime.enable');
await wait(1800);
await evaluate(`(() => {
  document.querySelector('#announcement-popup-dismiss')?.click();
  document.querySelector('#announcement-popup-dialog')?.close?.();
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close?.());
})()`);
await wait(100);

const checks = [];
function check(name, pass, detail = '') {
  checks.push({ name, pass: Boolean(pass), detail });
  if (!pass) console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
}

const result = await evaluate(`(async () => {
  const local = [];
  const check = (name, pass, detail = '') => local.push({ name, pass: Boolean(pass), detail });
  const wait = (ms) => new Promise((resolveWait) => setTimeout(resolveWait, ms));
  const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const aliceId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const nowIso = () => new Date().toISOString();
  const makeChallenge = (id, overrides = {}) => ({
    id, senderId: aliceId, senderUsername: 'Alice', senderCountryCode: 'US', senderAvatarData: '',
    recipientId: userId, recipientUsername: 'Bob', recipientCountryCode: 'GB', recipientAvatarData: '',
    challengeType: 'now', roomCode: 'ABC123', status: 'pending', createdAt: nowIso(), updatedAt: nowIso(),
    expiresAt: new Date(Date.now() + 3600000).toISOString(), metadata: {}, isIncoming: true, ...overrides,
  });
  const makeNotification = (id, challenge, overrides = {}) => ({
    id, type: 'challenge_received', senderUsername: 'Alice', senderAvatarData: '', challengeId: challenge.id,
    message: '@Alice sent you a challenge.', read: false, hidden: false, resolved: false, createdAt: nowIso(), ...overrides,
  });
  const emptyOverview = () => ({ friends: [], incomingRequests: [], outgoingRequests: [], blockedUsers: [], blockedBy: [], challengeNotifications: [] });
  const serverState = { overview: emptyOverview(), notifications: [], serverNow: null };
  const calls = [];
  let syncCalls = 0;
  let failSync = false;
  requestSocialApi = async (path, method = 'GET', body = {}) => {
    calls.push({ path, method, body: JSON.parse(JSON.stringify(body || {})) });
    if (path === '/social/notifications/sync') {
      syncCalls += 1;
      if (failSync) throw new Error('Network unavailable');
      return {
        overview: JSON.parse(JSON.stringify(serverState.overview)),
        notifications: JSON.parse(JSON.stringify(serverState.notifications)),
        serverNow: serverState.serverNow || nowIso(),
      };
    }
    if (path === '/social/notifications/hide') {
      const ids = new Set(body.notificationIds || []);
      serverState.notifications = serverState.notifications.filter((entry) => !ids.has(entry.id));
      return { hidden: ids.size };
    }
    if (path === '/social/notifications/read') {
      const ids = new Set(body.notificationIds || []);
      serverState.notifications = serverState.notifications.map((entry) => (ids.has(entry.id) ? { ...entry, read: true } : entry));
      return { marked: ids.size };
    }
    return {};
  };
  const sharedRows = () => [...document.querySelectorAll('#notification-list > li.notification-row')];
  const panels = () => ({
    top: sharedRows(),
    side: sharedRows(),
    topAll: [...document.querySelectorAll('#notification-list > li')],
    sideAll: [...document.querySelectorAll('#notification-list > li')],
    topButtons: [...document.querySelectorAll('#notification-list li.notification-row button')].map((button) => button.textContent.trim()),
    sideButtons: [...document.querySelectorAll('#notification-list li.notification-row button')].map((button) => button.textContent.trim()),
    bellBadge: document.querySelector('#notification-bell-badge'),
    sideBadge: document.querySelector('[data-social-badge="notifications"]'),
    dropdown: document.querySelector('#notification-dropdown'),
  });
  const panelsMatch = () => {
    const state = panels();
    const topText = state.top.map((row) => row.textContent.replace(/\\s+/g, ' ').trim());
    const sideText = state.side.map((row) => row.textContent.replace(/\\s+/g, ' ').trim());
    return topText.length === sideText.length && topText.every((text, index) => text === sideText[index]);
  };
  const badgesMatch = () => {
    const state = panels();
    const bellHidden = state.bellBadge.hidden;
    const sideHidden = state.sideBadge.hidden;
    return bellHidden === sideHidden && state.bellBadge.textContent === state.sideBadge.textContent;
  };
  authSession = { access_token: 'test-token-b', user: { id: userId, email: 'bob@example.com' } };
  socialOverview = emptyOverview();
  socialOverviewLoaded = false;
  notificationStore.status = 'signed_out';
  notificationStore.error = '';
  notificationStore.notifications = [];
  notificationStore.hasSnapshot = false;
  notificationStore.serverNowOffset = 0;
  myGamesChallengeError = '';
  localHiddenNotificationKeys = new Set();
  localReadNotificationKeys = new Set();
  saveHiddenNotificationKeys();
  saveReadNotificationKeys();
  localBotNotifications = [];
  saveLocalBotNotifications();
  window.__fakeSockets.length = 0;
  stopNotificationRealtime();

  // One shared panel: Mark all read, Hide rows, no second sidebar list, separate announcements.
  check('One shared notification panel has Mark all read and Hide-only rows', Boolean(document.querySelector('#notification-mark-all')) && Boolean(document.querySelector('#notification-dropdown')) && !document.querySelector('#social-notifications-list') && !document.querySelector('#challenge-popup-accept') && !document.querySelector('#challenge-popup-deny') && !document.querySelector('#challenge-popup-view'));
  check('Announcements megaphone stays separate from notification badge', document.querySelector('[data-social-panel="announcements"]')?.textContent.includes('📣') && document.querySelectorAll('[data-social-badge="notifications"]').length === 1 && document.querySelectorAll('[data-social-badge="announcements"]').length === 1 && document.querySelectorAll('.social-dock-button').length === 5);
  check('Challenges are separate from My Games', Boolean(document.querySelector('#challenges-page')) && !document.querySelector('[data-my-games-tab="received"]') && !document.querySelector('[data-my-games-tab="sent"]') && !document.querySelector('#my-games-count-received') && !document.querySelector('#my-games-count-sent'));

  // Incoming challenge: one shared source for both panels.
  const ch1 = makeChallenge('11111111-1111-4111-8111-111111111111');
  const n1 = makeNotification('22222222-2222-4222-8222-222222222222', ch1);
  serverState.overview = { ...emptyOverview(), challengeNotifications: [ch1] };
  serverState.notifications = [n1];
  const synced1 = await syncNotificationCenter();
  check('Sync returns ready with one authoritative notification', synced1 === true && notificationStore.status === 'ready' && notificationStore.notifications.length === 1);
  let state = panels();
  check('Top-right bell and sidebar entry use one shared notification list', panelsMatch() && state.top.length === 1 && state.side.length === 1 && document.querySelectorAll('#notification-list').length === 1);
  check('Shared notification row shows only Hide', state.topButtons.length === 1 && state.topButtons[0] === 'Hide' && state.sideButtons[0] === 'Hide', JSON.stringify(state.topButtons));
  check('Top-right bell and sidebar share one unread count', !state.bellBadge.hidden && !state.sideBadge.hidden && state.bellBadge.textContent === '1' && state.sideBadge.textContent === '1' && getUnreadNotificationCount() === 1);

  // Opening the bell or sidebar entry reuses the same panel and does not mark read.
  document.querySelector('#notification-bell').click();
  await wait(30);
  check('Top-right bell opens shared panel in topbar position', !panels().dropdown.hidden && panels().dropdown.dataset.placement === 'topbar' && document.querySelector('#notification-bell').getAttribute('aria-expanded') === 'true');
  check('Opening bell does not automatically mark notifications read', serverState.notifications[0].read === false && getUnreadNotificationCount() === 1 && panels().bellBadge.textContent === '1');
  document.querySelector('[data-social-panel="notifications"]').click();
  await wait(30);
  check('Sidebar Notifications opens the same shared panel beside the sidebar', !panels().dropdown.hidden && panels().dropdown.dataset.placement === 'sidebar' && document.querySelector('#social-panel').hidden && document.querySelector('[data-social-panel="notifications"]').getAttribute('aria-expanded') === 'true' && panels().top.length === 1);
  check('Opening sidebar notifications does not automatically mark read', serverState.notifications[0].read === false && getUnreadNotificationCount() === 1);

  challengesTab = 'received';
  renderChallengesPage();
  check('Incoming challenge is on the Challenges page Received tab with Accept and Deny', document.querySelector('#challenges-count-received').textContent === '1' && /Accept/.test(document.querySelector('#challenges-list').textContent) && /Deny/.test(document.querySelector('#challenges-list').textContent));
  check('Challenges page Sent tab has no pending challenge', document.querySelector('#challenges-count-sent').textContent === '0');
  showChallengePopup(ch1);
  const popupButtons = [...document.querySelectorAll('#challenge-popup button')].map((button) => button.textContent.trim());
  check('New-challenge popup shows Hide only', popupButtons.length === 1 && popupButtons[0] === 'Hide', JSON.stringify(popupButtons));
  hideChallengePopup();

  // Realtime socket joins once with recipient and challenge change streams.
  const fakeSocket = window.__fakeSockets[0];
  fakeSocket.open();
  const join = fakeSocket.sent.find((message) => message.event === 'phx_join');
  const changes = join?.payload?.config?.postgres_changes || [];
  check('Realtime socket uses one Supabase channel and shares access token', Boolean(fakeSocket) && fakeSocket.url.includes('/realtime/v1/websocket?apikey=test-anon-key') && join?.topic === 'realtime:openboard-notifications-' + userId && join?.payload?.access_token === 'test-token-b', fakeSocket?.url || 'missing');
  check('Realtime subscribes to own notifications and challenge changes', changes.some((entry) => entry.table === 'notifications' && entry.filter === 'recipient_id=eq.' + userId) && changes.some((entry) => entry.table === 'game_challenges'), JSON.stringify(changes));

  // Hide in the sidebar-positioned shared panel: both counters update immediately.
  const hideCallsBefore = calls.filter((call) => call.path === '/social/notifications/hide').length;
  document.querySelector('#notification-list .notification-hide-button').click();
  state = panels();
  check('Hiding from sidebar panel immediately removes notification from shared panels', state.top.length === 0 && state.side.length === 0, JSON.stringify({ top: state.top.length, side: state.side.length }));
  check('Hiding from sidebar panel immediately clears both unread badges', state.bellBadge.hidden && state.sideBadge.hidden && getUnreadNotificationCount() === 0);
  await wait(40);
  const hideCalls = calls.filter((call) => call.path === '/social/notifications/hide');
  check('Hide calls server with only the notification ID', hideCalls.length === hideCallsBefore + 1 && hideCalls.at(-1).body.notificationIds.length === 1 && hideCalls.at(-1).body.notificationIds[0] === n1.id && !('challengeId' in hideCalls.at(-1).body));
  renderChallengesPage();
  check('Hiding notification does not remove pending challenge from Challenges Received', document.querySelector('#challenges-count-received').textContent === '1' && /Accept/.test(document.querySelector('#challenges-list').textContent));
  await syncNotificationCenter();
  state = panels();
  check('Refresh after hide does not recreate notification from pending challenge', state.top.length === 0 && state.side.length === 0 && state.bellBadge.hidden && state.sideBadge.hidden && localHiddenNotificationKeys.has(n1.id));

  // Realtime insert delivers a new challenge notification to both panels without refresh.
  const ch2 = makeChallenge('33333333-3333-4333-8333-333333333333');
  const n2 = makeNotification('44444444-4444-4444-8444-444444444444', ch2);
  serverState.overview.challengeNotifications.push(ch2);
  serverState.notifications = [n2];
  const syncBeforeRealtime = syncCalls;
  fakeSocket.emit({ event: 'postgres_changes', payload: { data: { schema: 'public', table: 'notifications', eventType: 'INSERT', new: { id: n2.id } } } });
  await wait(400);
  state = panels();
  check('Realtime event reconciles server state into the shared panel and both badges', syncCalls > syncBeforeRealtime && panelsMatch() && state.top.length === 1 && state.side.length === 1 && state.bellBadge.textContent === '1' && state.sideBadge.textContent === '1', JSON.stringify({ syncBeforeRealtime, syncCalls, top: state.top.length, side: state.side.length }));
  check('Repeated syncs keep one Realtime socket', window.__fakeSockets.filter((socket) => socket.readyState !== 3).length === 1 && window.__fakeSockets.length === 1, String(window.__fakeSockets.length));

  // Mark all read from the top-right panel updates both badges without hiding rows.
  openNotificationPanel('topbar');
  await wait(10);
  document.querySelector('#notification-mark-all').click();
  await wait(40);
  state = panels();
  check('Mark all read updates the shared records and both unread badges', serverState.notifications.every((entry) => entry.read === true) && state.top.length === 1 && state.side.length === 1 && state.bellBadge.hidden && state.sideBadge.hidden && getUnreadNotificationCount() === 0 && document.querySelector('#notification-mark-all').disabled);

  // Hide in top-right bell updates shared panel and keeps challenge pending.
  document.querySelector('#notification-list .notification-hide-button').click();
  state = panels();
  check('Hiding in top-right bell immediately removes notification from shared panels', state.top.length === 0 && state.side.length === 0 && state.bellBadge.hidden && state.sideBadge.hidden);
  await wait(30);

  // Multiple notifications: hide one, keep the other and keep outgoing separate.
  const ch3 = makeChallenge('55555555-5555-4555-8555-555555555555', { senderUsername: 'Alice', roomCode: 'A1B2C3' });
  const ch4 = makeChallenge('66666666-6666-4666-8666-666666666666', { senderUsername: 'Dana', senderId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', roomCode: 'D4E5F6' });
  const ch5 = makeChallenge('77777777-7777-4777-8777-777777777777', { recipientId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', recipientUsername: 'Charlie', isIncoming: false });
  const n3 = makeNotification('88888888-8888-4888-8888-888888888888', ch3, { senderUsername: 'Alice' });
  const n4 = { ...makeNotification('99999999-9999-4999-8999-999999999999', ch4, { senderUsername: 'Dana' }), message: '@Dana sent you a challenge.' };
  serverState.overview = { ...emptyOverview(), challengeNotifications: [ch3, ch4, ch5] };
  serverState.notifications = [n3, n4];
  await syncNotificationCenter();
  state = panels();
  check('Multiple challenge notifications appear once in both panels and outgoing has none', state.top.length === 2 && state.side.length === 2 && panelsMatch() && state.bellBadge.textContent === '2' && state.sideBadge.textContent === '2');
  document.querySelector('#notification-list .notification-hide-button').click();
  await wait(30);
  state = panels();
  check('Hiding one notification keeps unrelated notification in both panels', state.top.length === 1 && state.side.length === 1 && panelsMatch() && state.bellBadge.textContent === '1' && state.sideBadge.textContent === '1', JSON.stringify({ top: state.top.length, side: state.side.length }));
  challengesTab = 'received';
  renderChallengesPage();
  check('Outgoing pending challenge is only in Challenges Sent', document.querySelector('#challenges-count-sent').textContent === '1' && document.querySelector('#challenges-count-received').textContent === '2');

  // Cancelled challenge: removes related notification and challenge, keeps unrelated ones.
  addLocalBotNotification('local-keep-1', 'bot_saved', 'Bot game saved.', '/my-games?tab=active', {});
  const ch6 = makeChallenge('aaaaaaaa-1111-4111-8111-111111111111', { senderUsername: 'Eve', roomCode: 'E7F8G9' });
  const n6 = { ...makeNotification('bbbbbbbb-1111-4111-8111-111111111111', ch6), senderUsername: 'Eve', message: '@Eve sent you a challenge.' };
  serverState.overview.challengeNotifications = [ch3, ch4, ch5, ch6];
  serverState.notifications = [n3, n4, n6];
  await syncNotificationCenter();
  check('Local device notification joins the same shared panel data', panels().top.length === 3 && panels().side.length === 3 && panelsMatch());
  serverState.overview.challengeNotifications = [
    ...serverState.overview.challengeNotifications.map((entry) => (entry.id === ch4.id ? { ...entry, status: 'cancelled' } : entry)),
  ];
  serverState.notifications = [n4, n6];
  await syncNotificationCenter();
  state = panels();
  check('Cancelled challenge removes only its linked notification and keeps unrelated notification', !displayNotifications().some((entry) => entry.challengeId === ch4.id) && displayNotifications().some((entry) => entry.challengeId === ch6.id) && state.top.length === 2 && state.side.length === 2 && panelsMatch(), JSON.stringify(displayNotifications().map((entry) => entry.challengeId || entry.id)));
  renderChallengesPage();
  check('Cancelled challenge disappears from Challenges Received while Sent stays', document.querySelector('#challenges-count-received').textContent === '2' && document.querySelector('#challenges-count-sent').textContent === '1');
  serverState.notifications = [n4, n6];
  await syncNotificationCenter();
  check('Stale server notification for cancelled challenge is discarded on refresh', !displayNotifications().some((entry) => entry.challengeId === ch4.id) && notificationStore.notifications.every((entry) => entry.challengeId !== ch4.id));
  check('Resolving a challenge does not remove unrelated local notification', displayNotifications().some((entry) => entry.id === 'local-keep-1'));
  localBotNotifications = [];
  saveLocalBotNotifications();

  // Server-time expiration: browser clock alone would not expire this challenge.
  const ch7 = makeChallenge('cccccccc-1111-4111-8111-111111111111', { expiresAt: new Date(Date.now() + 10000).toISOString() });
  const n7 = makeNotification('dddddddd-1111-4111-8111-111111111111', ch7);
  serverState.overview = { ...emptyOverview(), challengeNotifications: [ch7] };
  serverState.notifications = [n7];
  serverState.serverNow = new Date(Date.now() + 20000).toISOString();
  await syncNotificationCenter();
  state = panels();
  check('Expired challenge notification is removed using server time', !displayNotifications().some((entry) => entry.challengeId === ch7.id) && state.bellBadge.hidden && state.sideBadge.hidden, JSON.stringify(displayNotifications()));
  renderChallengesPage();
  check('Expired challenge is not pending on the Challenges page', document.querySelector('#challenges-count-received').textContent === '0');
  serverState.serverNow = null;

  // Accepted, declined, and expired terminal statuses filter linked notifications.
  for (const status of ['accepted', 'declined', 'expired']) {
    const ch = makeChallenge('eeeeeeee-1111-4111-8111-111111111111', { status });
    serverState.overview = { ...emptyOverview(), challengeNotifications: [ch] };
    serverState.notifications = [makeNotification('ffffffff-1111-4111-8111-111111111111', ch)];
    await syncNotificationCenter();
    check(status + ' challenge removes its linked notification from both panels', displayNotifications().length === 0 && panels().top.length === 0 && panels().side.length === 0 && panels().bellBadge.hidden && panels().sideBadge.hidden);
  }

  // Account-service network failure during token refresh must not sign the user out.
  const originalRequestSupabaseAuth = requestSupabaseAuth;
  const originalLiveSession = authSession;
  authSession = { ...originalLiveSession, expires_at: 1, refresh_token: 'test-refresh' };
  requestSupabaseAuth = async () => {
    const error = new Error('The account service is unavailable right now. Try again later.');
    error.accountServiceUnavailable = true;
    throw error;
  };
  let refreshError = null;
  try { await getValidAuthSession(); } catch (error) { refreshError = error; }
  check('Temporary account-service failure during token refresh keeps sign-in for retry', Boolean(refreshError) && /could not be reached/i.test(refreshError.message) && authSession?.access_token === 'test-token-b', refreshError?.message || 'none');
  requestSupabaseAuth = originalRequestSupabaseAuth;
  authSession = originalLiveSession;

  // Error state clears stale notification content and both panels show the same message.
  const ch8 = makeChallenge('12121212-1111-4111-8111-111111111111');
  serverState.overview = { ...emptyOverview(), challengeNotifications: [ch8] };
  serverState.notifications = [makeNotification('13131313-1111-4111-8111-111111111111', ch8)];
  await syncNotificationCenter();
  failSync = true;
  const failed = await syncNotificationCenter();
  state = panels();
  const sharedError = state.topAll[0]?.textContent || '';
  challengesTab = 'received';
  document.querySelector('#challenges-page').hidden = false;
  renderChallengesPage();
  check('Sync failure shows one shared error state with Retry instead of stale rows', failed === false && state.top.length === 0 && state.side.length === 0 && state.topAll.length === 1 && state.sideAll.length === 1 && /temporarily unavailable/i.test(sharedError) && /Retry/.test(sharedError) && state.bellBadge.hidden && state.sideBadge.hidden, sharedError);
  check('Sync failure clears stale Challenges page rows and reports error', document.querySelector('#challenges-count-received').textContent === '0' && /could not be synced/i.test(document.querySelector('#challenges-status').textContent));
  failSync = false;
  serverState.overview = emptyOverview();
  serverState.notifications = [];
  document.querySelector('#notification-list .notification-state-error button').click();
  await wait(60);
  check('Retry after failure recovers the shared panel', panels().top.length === 0 && panels().side.length === 0 && panelsMatch() && panelTextIncludes('You are all caught up.') && notificationStore.status === 'ready');

  // Realtime disconnect schedules one reconnect and cleanup clears it.
  const socketCountBeforeClose = window.__fakeSockets.length;
  fakeSocket.close();
  check('Realtime disconnect schedules reconnection', notificationRealtime.reconnectTimer !== null);
  stopNotificationRealtime();
  check('Realtime cleanup clears timers and socket state', notificationRealtime.reconnectTimer === null && notificationRealtime.socket === null && window.__fakeSockets.length === socketCountBeforeClose);

  function panelTextIncludes(text) {
    return (document.querySelector('#notification-list').textContent || '').includes(text)
      && document.querySelectorAll('#notification-list').length === 1 && !document.querySelector('#social-notifications-list');
  }

  // Final fresh notification for visual check.
  const ch9 = makeChallenge('14141414-1111-4111-8111-111111111111');
  serverState.overview = { ...emptyOverview(), challengeNotifications: [ch9] };
  serverState.notifications = [makeNotification('15151515-1111-4111-8111-111111111111', ch9)];
  await syncNotificationCenter();
  document.querySelector('#toast-stack').replaceChildren();
  hideChallengePopup();
  document.querySelector('#notification-dropdown').hidden = false;
  refreshNotificationDropdown();
  window.scrollTo(0, 0);
  return local;
})()`);
for (const entry of result) checks.push(entry);
check('No runtime errors were logged', consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 8)));
const screenshot = await send('Page.captureScreenshot', { format: 'png' });
if (screenshot.result?.data) writeFileSync(resolve(root, 'assets/notification-hide-only.png'), Buffer.from(screenshot.result.data, 'base64'));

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
console.log(JSON.stringify({ ok: checks.every((entry) => entry.pass), checks }, null, 2));
process.exit(checks.every((entry) => entry.pass) ? 0 : 1);
