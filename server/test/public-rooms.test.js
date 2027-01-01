const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { after, before, test } = require('node:test');
const WebSocket = require('ws');

let serverProcess;
let endpoint;
let authServer;
let authUrl;
const authUsers = new Map();
const passwordRecoveryRequests = [];
const ratedGameRequests = [];
const signupRequests = [];
const socialFriendRequests = [];
const socialFriendships = [];
const socialDirectMessages = [];
const socialBlocks = [];
const socialChallenges = [];
const onlineGameHistory = [];
const savedOnlineGames = new Map();
let userIdCounter = 1;
let socialIdCounter = 1;
let profileSchemaMissingOptionalColumns = false;
let socialSchemaMissing = false;
let legacySocialSchema = false;

function nextSocialId() {
  return `10000000-0000-4000-8000-${String(socialIdCounter++).padStart(12, '0')}`;
}

async function findOpenPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(port) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${port}/health`, (response) => {
          response.resume();
          response.statusCode === 200 ? resolve() : reject(new Error(`Unexpected status ${response.statusCode}`));
        }).on('error', reject);
      });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('Online room server did not start in time.');
}

function createAccount(username, verified = false, countryCode = null) {
  const token = `test-access-token-long-${userIdCounter}`;
  const id = `00000000-0000-4000-8000-${String(userIdCounter++).padStart(12, '0')}`;
  authUsers.set(token, {
    id,
    username,
    country_code: countryCode,
    bio: '',
    avatar_data: null,
    email: `${username.toLowerCase()}@example.test`,
    online_elo: 1200,
    online_games: 0,
    online_wins: 0,
    online_draws: 0,
    online_losses: 0,
    online_chaos_elo: 1200,
    online_chaos_games: 0,
    online_chaos_wins: 0,
    online_chaos_draws: 0,
    online_chaos_losses: 0,
    password: 'test-password-123',
    email_confirmed_at: verified ? new Date().toISOString() : null,
    confirmed_at: verified ? new Date().toISOString() : null,
  });
  return token;
}

function makeAuthorizationHeader(accessToken) {
  const scheme = 'Bearer';
  return `${scheme} ${accessToken}`;
}

async function connect(origin, username = 'Host') {
  const token = createAccount(username);
  return connectWithAccessToken(token, username, origin);
}

async function connectWithAccessToken(token, username, origin, endpointUrl = endpoint) {
  const socket = new WebSocket(endpointUrl, origin ? { origin } : {});
  await once(socket, 'open');
  const authenticated = request(socket, { type: 'authenticate', accessToken: token });
  assert.deepEqual(await authenticated, {
    type: 'authenticated',
    username,
    ...(authUsers.get(token)?.country_code ? { countryCode: authUsers.get(token).country_code } : {}),
  });
  return socket;
}

function request(socket, message) {
  const response = once(socket, 'message').then(([data]) => JSON.parse(data.toString()));
  socket.send(JSON.stringify(message));
  return response;
}

function postJson(url, payload, origin = 'https://sample-user.github.io', additionalHeaders = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request(url, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        ...additionalHeaders,
      },
    }, (response) => {
      let rawBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { rawBody += chunk; });
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: JSON.parse(rawBody),
      }));
    });
    request.on('error', reject);
    request.end(JSON.stringify(payload));
  });
}

function getJson(url, accessToken = '', origin = 'https://sample-user.github.io') {
  return new Promise((resolve, reject) => {
    const request = http.request(url, {
      method: 'GET',
      headers: {
        Origin: origin,
        ...(accessToken ? { Authorization: makeAuthorizationHeader(accessToken) } : {}),
      },
    }, (response) => {
      let rawBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { rawBody += chunk; });
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: JSON.parse(rawBody),
      }));
    });
    request.on('error', reject);
    request.end();
  });
}

function patchJson(url, payload, accessToken, origin = 'https://sample-user.github.io') {
  return new Promise((resolve, reject) => {
    const request = http.request(url, {
      method: 'PATCH',
      headers: {
        Origin: origin,
        Authorization: makeAuthorizationHeader(accessToken),
        'Content-Type': 'application/json',
      },
    }, (response) => {
      let rawBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { rawBody += chunk; });
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: JSON.parse(rawBody),
      }));
    });
    request.on('error', reject);
    request.end(JSON.stringify(payload));
  });
}

function socialUrl(pathname) {
  const url = new URL(endpoint);
  url.protocol = 'http:';
  url.pathname = pathname;
  return url;
}

function waitForMessage(socket, predicate) {
  return new Promise((resolve, reject) => {
    let lastMessage;
    const timeout = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error(`Timed out waiting for the expected room message. Last message: ${JSON.stringify(lastMessage)}`));
    }, 10_000);
    const onMessage = (data) => {
      const message = JSON.parse(data.toString());
      lastMessage = message;
      if (!predicate(message)) return;
      clearTimeout(timeout);
      socket.off('message', onMessage);
      resolve(message);
    };
    socket.on('message', onMessage);
  });
}

function sendAndWait(socket, payload, predicate) {
  const response = waitForMessage(socket, predicate);
  socket.send(JSON.stringify(payload));
  return response;
}

async function assertReplacementStartsNewGame(departureType) {
  const host = await connect(undefined, `ResetHost${departureType}`);
  const departingGuest = await connect(undefined, `ResetGuest${departureType}`);
  const replacement = await connect(undefined, `Replacement${departureType}`);
  try {
    const room = await request(host, {
      type: 'create-public-room',
      lobbyName: `Reset after ${departureType}`,
    });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    await Promise.all([
      request(departingGuest, { type: 'join-public-room', code: room.code }),
      hostStart,
    ]);

    await sendAndWait(host, { type: 'move', from: 'e2', to: 'e4' }, (message) => message.type === 'move');
    const opponentLeft = waitForMessage(host, (message) => message.type === 'opponent-left');
    if (departureType === 'leave') {
      await sendAndWait(departingGuest, { type: 'leave-room' }, (message) => message.type === 'left-room');
    } else {
      departingGuest.close();
    }
    await opponentLeft;

    const replacementHostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const replacementStart = request(replacement, {
      type: 'join-public-room',
      code: room.code,
    });
    const [hostGame, replacementGame] = await Promise.all([replacementHostStart, replacementStart]);
    const initialFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    assert.equal(hostGame.fen, initialFen);
    assert.equal(replacementGame.fen, initialFen);
    assert.equal(hostGame.pgn, '');
    assert.equal(replacementGame.pgn, '');
    assert.equal(replacementGame.color, 'b');
  } finally {
    host.close();
    departingGuest.close();
    replacement.close();
  }
}

before(async () => {
  authServer = http.createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    const token = request.headers.authorization?.split(/\s+/, 2)[1] || '';
    const user = authUsers.get(token);
    if (new URL(request.url, 'http://localhost').pathname === '/auth/v1/signup') {
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      const { email, password, data } = JSON.parse(rawBody);
      const accessToken = createAccount(data.username, false, data.country_code || null);
      const account = authUsers.get(accessToken);
      account.email = email;
      account.password = password;
      signupRequests.push({
        username: data.username,
        countryCode: data.country_code || null,
        redirectTo: new URL(request.url, 'http://localhost').searchParams.get('redirect_to'),
      });
      response.writeHead(200).end(JSON.stringify({
        access_token: accessToken,
        refresh_token: `test-refresh-${accessToken}`,
        user: { id: account.id, email },
      }));
      return;
    }
    if (request.url === '/auth/v1/user') {
      response.writeHead(user ? 200 : 401).end(JSON.stringify(user || { message: 'Invalid token' }));
      return;
    }
    if (request.url?.startsWith('/auth/v1/recover')) {
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      passwordRecoveryRequests.push({
        ...JSON.parse(rawBody),
        redirectTo: new URL(request.url, 'http://localhost').searchParams.get('redirect_to'),
      });
      response.writeHead(200).end('{}');
      return;
    }
    if (request.url === '/auth/v1/verify') {
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      const { email, token: recoveryToken, type } = JSON.parse(rawBody);
      const account = [...authUsers.entries()].find(([, candidate]) => candidate.email === email);
      const verified = type === 'recovery' && recoveryToken === '123456' && account;
      response.writeHead(verified ? 200 : 400).end(JSON.stringify(verified
        ? {
          access_token: account[0],
          refresh_token: `test-refresh-${account[0]}`,
          user: { id: account[1].id, email: account[1].email, username: account[1].username },
        }
        : { message: 'Invalid token' }));
      return;
    }
    if (request.url?.startsWith('/rest/v1/rpc/openboard_social_')
      || [
        '/rest/v1/rpc/openboard_send_friend_request',
        '/rest/v1/rpc/openboard_respond_friend_request',
        '/rest/v1/rpc/openboard_send_direct_message',
        '/rest/v1/rpc/openboard_load_direct_messages',
        '/rest/v1/rpc/openboard_set_profile_country',
        '/rest/v1/rpc/openboard_update_profile',
        '/rest/v1/rpc/openboard_block_user',
        '/rest/v1/rpc/openboard_hide_notifications',
        '/rest/v1/rpc/openboard_list_notifications',
        '/rest/v1/rpc/openboard_mark_notifications_read',
        '/rest/v1/rpc/openboard_create_game_challenge',
        '/rest/v1/rpc/openboard_respond_game_challenge',
        '/rest/v1/rpc/openboard_cancel_game_challenge',
        '/rest/v1/rpc/openboard_close_rematch_challenge',
        '/rest/v1/rpc/openboard_load_online_game_history',
        '/rest/v1/rpc/openboard_save_online_game',
        '/rest/v1/rpc/openboard_load_online_games',
      ].includes(request.url)) {
      if (socialSchemaMissing) {
        response.writeHead(404).end(JSON.stringify({
          code: 'PGRST202',
          message: 'Could not find the function in the schema cache.',
        }));
        return;
      }
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      const body = JSON.parse(rawBody);
      if (legacySocialSchema && [
        '/rest/v1/rpc/openboard_list_notifications',
        '/rest/v1/rpc/openboard_mark_notifications_read',
        '/rest/v1/rpc/openboard_hide_notifications',
        '/rest/v1/rpc/openboard_cancel_game_challenge',
        '/rest/v1/rpc/openboard_save_online_game',
        '/rest/v1/rpc/openboard_load_online_games',
        '/rest/v1/rpc/openboard_close_rematch_challenge',
      ].includes(request.url)) {
        response.writeHead(404).end(JSON.stringify({
          code: 'PGRST202',
          message: 'Could not find the function in the schema cache.',
        }));
        return;
      }
      if (legacySocialSchema && request.url === '/rest/v1/rpc/openboard_create_game_challenge'
        && Object.prototype.hasOwnProperty.call(body, 'p_metadata')) {
        response.writeHead(404).end(JSON.stringify({
          code: 'PGRST202',
          message: 'Could not find the function in the schema cache.',
        }));
        return;
      }
      let result;
      if (request.url === '/rest/v1/rpc/openboard_load_online_game_history') {
        result = onlineGameHistory
          .filter((entry) => entry.whiteId === body.p_user_id || entry.blackId === body.p_user_id)
          .map((entry) => {
            const opponentId = entry.whiteId === body.p_user_id ? entry.blackId : entry.whiteId;
            const opponent = [...authUsers.values()].find((candidate) => candidate.id === opponentId);
            return {
              id: entry.id,
              createdAt: entry.createdAt,
              opponentUsername: opponent.username,
              playerColor: entry.whiteId === body.p_user_id ? 'w' : 'b',
              result: entry.result,
              termination: entry.termination,
              pgn: entry.pgn,
              roomCode: entry.roomCode,
            };
          });
      } else if (request.url === '/rest/v1/rpc/openboard_social_overview') {
        const friendIds = socialFriendships
          .filter(([low, high]) => low === body.p_user_id || high === body.p_user_id)
          .map(([low, high]) => low === body.p_user_id ? high : low);
        const friends = friendIds.map((friendId) => {
          const peer = [...authUsers.values()].find((candidate) => candidate.id === friendId);
          const messages = socialDirectMessages
            .filter((message) => (
              (message.senderId === body.p_user_id && message.recipientId === friendId)
              || (message.senderId === friendId && message.recipientId === body.p_user_id)
            ))
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
          const latest = messages[0];
          return {
            id: friendId,
            username: peer.username,
            countryCode: peer.country_code,
            bio: peer.bio,
            avatarData: peer.avatar_data,
            lastMessage: latest?.body || null,
            lastMessageAt: latest?.createdAt || null,
            lastMessageFromMe: latest?.senderId === body.p_user_id,
            unreadCount: messages.filter((message) => (
              message.senderId === friendId
              && message.recipientId === body.p_user_id
              && !message.readAt
            )).length,
          };
        });
        result = {
          friends,
          incomingRequests: socialFriendRequests
            .filter((entry) => entry.recipientId === body.p_user_id && entry.status === 'pending')
            .map((entry) => {
              const sender = [...authUsers.values()].find((candidate) => candidate.id === entry.senderId);
              return { id: entry.id, username: sender.username, countryCode: sender.country_code, avatarData: sender.avatar_data, createdAt: entry.createdAt };
            }),
          outgoingRequests: socialFriendRequests
            .filter((entry) => entry.senderId === body.p_user_id && entry.status === 'pending')
            .map((entry) => {
              const recipient = [...authUsers.values()].find((candidate) => candidate.id === entry.recipientId);
              return { id: entry.id, username: recipient.username, countryCode: recipient.country_code, avatarData: recipient.avatar_data, createdAt: entry.createdAt };
            }),
          blockedUsers: socialBlocks
            .filter((entry) => entry.blockerId === body.p_user_id)
            .map((entry) => {
              const blocked = [...authUsers.values()].find((candidate) => candidate.id === entry.blockedId);
              return { id: blocked.id, username: blocked.username };
            }),
          blockedBy: socialBlocks
            .filter((entry) => entry.blockedId === body.p_user_id)
            .map((entry) => entry.blockerId),
          challengeNotifications: socialChallenges
            .filter((entry) => entry.senderId === body.p_user_id || entry.recipientId === body.p_user_id)
            .map((entry) => {
              const sender = [...authUsers.values()].find((candidate) => candidate.id === entry.senderId);
              const recipient = [...authUsers.values()].find((candidate) => candidate.id === entry.recipientId);
              return {
                id: entry.id,
                senderId: sender.id,
                senderUsername: sender.username,
                senderCountryCode: sender.country_code,
                senderAvatarData: sender.avatar_data,
                recipientId: recipient.id,
                recipientUsername: recipient.username,
                recipientCountryCode: recipient.country_code,
                recipientAvatarData: recipient.avatar_data,
                challengeType: entry.challengeType,
                roomCode: entry.roomCode,
                scheduledAt: entry.scheduledAt,
                status: entry.status,
                createdAt: entry.createdAt,
                isIncoming: entry.recipientId === body.p_user_id,
              };
            }),
        };
      } else if (request.url === '/rest/v1/rpc/openboard_create_game_challenge') {
        const recipient = [...authUsers.values()].find((candidate) => (
          candidate.username.toLowerCase() === body.p_username_key
        ));
        if (!recipient || recipient.id === body.p_sender_id) {
          response.writeHead(400).end(JSON.stringify({ message: 'No player was found with that username.' }));
          return;
        }
        if (socialBlocks.some((entry) => (
          (entry.blockerId === body.p_sender_id && entry.blockedId === recipient.id)
          || (entry.blockerId === recipient.id && entry.blockedId === body.p_sender_id)
        ))) {
          response.writeHead(400).end(JSON.stringify({ message: 'This player cannot receive a challenge.' }));
          return;
        }
        const existing = socialChallenges.find((entry) => (
          entry.senderId === body.p_sender_id
          && entry.recipientId === recipient.id
          && entry.status === 'pending'
        ));
        if (existing) {
          result = {
            status: 'already_pending',
            id: existing.id,
            challengeType: existing.challengeType,
            roomCode: existing.roomCode,
          };
        } else {
          const entry = {
            id: nextSocialId(),
            senderId: body.p_sender_id,
            recipientId: recipient.id,
            challengeType: body.p_challenge_type,
            roomCode: body.p_room_code,
            scheduledAt: body.p_scheduled_at,
            status: 'pending',
            createdAt: new Date().toISOString(),
          };
          socialChallenges.push(entry);
          result = { status: 'sent', id: entry.id };
        }
      } else if (request.url === '/rest/v1/rpc/openboard_respond_game_challenge') {
        const challenge = socialChallenges.find((entry) => (
          entry.id === body.p_challenge_id
          && entry.recipientId === body.p_user_id
          && entry.status === 'pending'
        ));
        if (!challenge) {
          response.writeHead(400).end(JSON.stringify({ message: 'That challenge is no longer available.' }));
          return;
        }
        challenge.status = body.p_accept ? 'accepted' : 'declined';
        result = { status: challenge.status };
      } else if (request.url === '/rest/v1/rpc/openboard_close_rematch_challenge') {
        const challenge = socialChallenges.find((entry) => (
          entry.id === body.p_challenge_id
          && entry.challengeType === 'rematch'
          && entry.status === 'pending'
          && (entry.senderId === body.p_user_id || entry.recipientId === body.p_user_id)
        ));
        if (!challenge) {
          response.writeHead(400).end(JSON.stringify({ message: 'That rematch notification is no longer active.' }));
          return;
        }
        challenge.status = 'expired';
        result = { status: 'expired' };
      } else if (request.url === '/rest/v1/rpc/openboard_send_friend_request') {
        const recipient = [...authUsers.values()].find((candidate) => (
          candidate.username.toLowerCase() === body.p_username_key
        ));
        if (!recipient) {
          result = { status: 'not_found' };
        } else if (socialBlocks.some((entry) => (
          (entry.blockerId === body.p_sender_id && entry.blockedId === recipient.id)
          || (entry.blockerId === recipient.id && entry.blockedId === body.p_sender_id)
        ))) {
          response.writeHead(400).end(JSON.stringify({ message: 'This player cannot receive a friend request.' }));
          return;
        } else if (socialFriendships.some(([low, high]) => (
          low === body.p_sender_id && high === recipient.id
          || low === recipient.id && high === body.p_sender_id
        ))) {
          result = { status: 'already_friends' };
        } else {
          const existing = socialFriendRequests.find((entry) => (
            entry.status === 'pending'
            && ((entry.senderId === body.p_sender_id && entry.recipientId === recipient.id)
              || (entry.senderId === recipient.id && entry.recipientId === body.p_sender_id))
          ));
          if (existing) {
            result = {
              status: existing.senderId === body.p_sender_id ? 'pending' : 'incoming',
              id: existing.id,
            };
          } else {
            const entry = {
              id: nextSocialId(),
              senderId: body.p_sender_id,
              recipientId: recipient.id,
              status: 'pending',
              createdAt: new Date().toISOString(),
            };
            socialFriendRequests.push(entry);
            result = { status: 'pending', id: entry.id };
          }
        }
      } else if (request.url === '/rest/v1/rpc/openboard_respond_friend_request') {
        const entry = socialFriendRequests.find((candidate) => (
          candidate.id === body.p_request_id
          && candidate.recipientId === body.p_user_id
          && candidate.status === 'pending'
        ));
        if (!entry) {
          response.writeHead(400).end(JSON.stringify({ message: 'That friend request is no longer available.' }));
          return;
        }
        entry.status = body.p_accept ? 'accepted' : 'declined';
        if (body.p_accept) {
          const [low, high] = [entry.senderId, entry.recipientId].sort();
          socialFriendships.push([low, high]);
        }
        result = { accepted: body.p_accept };
      } else if (request.url === '/rest/v1/rpc/openboard_send_direct_message') {
        const recipient = [...authUsers.values()].find((candidate) => (
          candidate.username.toLowerCase() === body.p_recipient_username_key
        ));
        if (!recipient || recipient.id === body.p_sender_id) {
          response.writeHead(400).end(JSON.stringify({ message: 'No player was found with that username.' }));
          return;
        }
        if (socialBlocks.some((entry) => (
          (entry.blockerId === body.p_sender_id && entry.blockedId === recipient.id)
          || (entry.blockerId === recipient.id && entry.blockedId === body.p_sender_id)
        ))) {
          response.writeHead(400).end(JSON.stringify({ message: 'You cannot message this player.' }));
          return;
        }
        const [low, high] = [body.p_sender_id, recipient.id].sort();
        if (!socialFriendships.some(([friendLow, friendHigh]) => friendLow === low && friendHigh === high)) {
          response.writeHead(400).end(JSON.stringify({ message: 'You can message players after you are friends.' }));
          return;
        }
        const message = {
          id: nextSocialId(),
          senderId: body.p_sender_id,
          recipientId: recipient.id,
          body: body.p_body,
          createdAt: new Date().toISOString(),
          readAt: null,
        };
        socialDirectMessages.push(message);
        result = message;
      } else if (request.url === '/rest/v1/rpc/openboard_load_direct_messages') {
        const [low, high] = [body.p_user_id, body.p_peer_id].sort();
        if (socialBlocks.some((entry) => (
          (entry.blockerId === body.p_user_id && entry.blockedId === body.p_peer_id)
          || (entry.blockerId === body.p_peer_id && entry.blockedId === body.p_user_id)
        ))) {
          response.writeHead(400).end(JSON.stringify({ message: 'You cannot message this player.' }));
          return;
        }
        if (!socialFriendships.some(([friendLow, friendHigh]) => friendLow === low && friendHigh === high)) {
          response.writeHead(400).end(JSON.stringify({ message: 'You can message players after you are friends.' }));
          return;
        }
        for (const message of socialDirectMessages) {
          if (message.senderId === body.p_peer_id && message.recipientId === body.p_user_id && !message.readAt) {
            message.readAt = new Date().toISOString();
          }
        }
        result = socialDirectMessages.filter((message) => (
          (message.senderId === body.p_user_id && message.recipientId === body.p_peer_id)
          || (message.senderId === body.p_peer_id && message.recipientId === body.p_user_id)
        ));
      } else if (request.url === '/rest/v1/rpc/openboard_set_profile_country') {
        const account = [...authUsers.values()].find((candidate) => candidate.id === body.p_user_id);
        if (!account) {
          response.writeHead(400).end(JSON.stringify({ message: 'Your player profile could not be found.' }));
          return;
        }
        account.country_code = body.p_country_code;
        result = { countryCode: account.country_code };
      } else if (request.url === '/rest/v1/rpc/openboard_update_profile') {
        const account = [...authUsers.values()].find((candidate) => candidate.id === body.p_user_id);
        if (!account) {
          response.writeHead(400).end(JSON.stringify({ message: 'Your player profile could not be found.' }));
          return;
        }
        account.country_code = body.p_country_code || account.country_code;
        if (body.p_bio !== null) account.bio = body.p_bio;
        if (body.p_avatar_data !== null) account.avatar_data = body.p_avatar_data || null;
        result = { id: account.id, username: account.username };
      } else if (request.url === '/rest/v1/rpc/openboard_block_user') {
        const target = [...authUsers.values()].find((candidate) => (
          candidate.username.toLowerCase() === body.p_target_username_key
        ));
        if (!target || target.id === body.p_user_id) {
          response.writeHead(400).end(JSON.stringify({ message: 'No other player was found with that username.' }));
          return;
        }
        const existing = socialBlocks.find((entry) => (
          entry.blockerId === body.p_user_id && entry.blockedId === target.id
        ));
        if (body.p_block && !existing) {
          socialBlocks.push({ blockerId: body.p_user_id, blockedId: target.id });
          const [low, high] = [body.p_user_id, target.id].sort();
          const friendshipIndex = socialFriendships.findIndex(([friendLow, friendHigh]) => (
            friendLow === low && friendHigh === high
          ));
          if (friendshipIndex >= 0) socialFriendships.splice(friendshipIndex, 1);
          for (let index = socialFriendRequests.length - 1; index >= 0; index -= 1) {
            const request = socialFriendRequests[index];
            if ((request.senderId === body.p_user_id && request.recipientId === target.id)
              || (request.senderId === target.id && request.recipientId === body.p_user_id)) {
              socialFriendRequests.splice(index, 1);
            }
          }
          for (const challenge of socialChallenges) {
            if (challenge.status === 'pending'
              && ((challenge.senderId === body.p_user_id && challenge.recipientId === target.id)
                || (challenge.senderId === target.id && challenge.recipientId === body.p_user_id))) {
              challenge.status = 'expired';
            }
          }
        } else if (!body.p_block && existing) {
          socialBlocks.splice(socialBlocks.indexOf(existing), 1);
        }
        result = { blocked: body.p_block };
      } else if (request.url === '/rest/v1/rpc/openboard_save_online_game') {
        const game = body.p_game && typeof body.p_game === 'object' ? body.p_game : {};
        const existing = savedOnlineGames.get(game.id);
        const expected = Number.isInteger(game.expectedVersion) ? game.expectedVersion : null;
        if (existing && expected !== null && existing.version !== expected) {
          response.writeHead(400).end(JSON.stringify({
            message: 'That game changed on another device. Reload the game before saving.',
          }));
          return;
        }
        const now = new Date().toISOString();
        const record = {
          ...game,
          version: (existing?.version || 0) + 1,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
          completedAt: game.status !== 'active' ? (existing?.completedAt || now) : null,
        };
        delete record.expectedVersion;
        savedOnlineGames.set(game.id, record);
        result = { id: record.id, version: record.version, status: record.status };
      } else if (request.url === '/rest/v1/rpc/openboard_load_online_games') {
        result = [...savedOnlineGames.values()]
          .filter((game) => game.whiteId === body.p_user_id || game.blackId === body.p_user_id)
          .map((game) => ({
            ...game,
            whiteUsername: [...authUsers.values()].find((candidate) => candidate.id === game.whiteId)?.username || 'White',
            blackUsername: [...authUsers.values()].find((candidate) => candidate.id === game.blackId)?.username || null,
          }));
      } else if (request.url === '/rest/v1/rpc/openboard_hide_notifications') {
        result = { hidden: Array.isArray(body.p_notification_ids) ? body.p_notification_ids.length : 0 };
      } else if (request.url === '/rest/v1/rpc/openboard_list_notifications') {
        result = [];
      } else if (request.url === '/rest/v1/rpc/openboard_mark_notifications_read') {
        result = { marked: body.p_all === true ? 0 : (Array.isArray(body.p_notification_ids) ? body.p_notification_ids.length : 0) };
      } else if (request.url === '/rest/v1/rpc/openboard_cancel_game_challenge') {
        const challenge = socialChallenges.find((entry) => (
          entry.id === body.p_challenge_id
          && entry.senderId === body.p_user_id
          && entry.status === 'pending'
        ));
        if (!challenge) {
          response.writeHead(400).end(JSON.stringify({ message: 'Only a pending challenge sent by you can be cancelled.' }));
          return;
        }
        challenge.status = 'cancelled';
        result = { status: 'cancelled', id: challenge.id };
      }
      response.writeHead(200).end(JSON.stringify(result));
      return;
    }
    if (request.url === '/rest/v1/rpc/settle_openboard_rated_game') {
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      const requestBody = JSON.parse(rawBody);
      const {
        p_white_id: whiteId,
        p_black_id: blackId,
        p_white_score: whiteScore,
      } = requestBody;
      const whiteEntry = [...authUsers.entries()].find(([, candidate]) => candidate.id === whiteId);
      const blackEntry = [...authUsers.entries()].find(([, candidate]) => candidate.id === blackId);
      if (!whiteEntry || !blackEntry) {
        response.writeHead(400).end(JSON.stringify({ message: 'Player profile missing' }));
        return;
      }
      const white = whiteEntry[1];
      const black = blackEntry[1];
      const whiteExpected = 1 / (1 + (10 ** ((black.online_elo - white.online_elo) / 400)));
      const blackExpected = 1 - whiteExpected;
      white.online_elo = Math.max(100, Math.round(white.online_elo + (32 * (whiteScore - whiteExpected))));
      black.online_elo = Math.max(100, Math.round(black.online_elo + (32 * ((1 - whiteScore) - blackExpected))));
      white.online_games += 1;
      black.online_games += 1;
      const whiteResult = whiteScore === 1 ? 'win' : whiteScore === 0 ? 'loss' : 'draw';
      const blackResult = whiteScore === 0 ? 'win' : whiteScore === 1 ? 'loss' : 'draw';
      const whiteResultField = whiteResult === 'win' ? 'wins' : whiteResult === 'loss' ? 'losses' : 'draws';
      const blackResultField = blackResult === 'win' ? 'wins' : blackResult === 'loss' ? 'losses' : 'draws';
      white[`online_${whiteResultField}`] += 1;
      black[`online_${blackResultField}`] += 1;
      if (requestBody.p_chaos) {
        const whiteChaosExpected = 1 / (1 + (10 ** ((black.online_chaos_elo - white.online_chaos_elo) / 400)));
        const blackChaosExpected = 1 - whiteChaosExpected;
        white.online_chaos_elo = Math.max(100, Math.round(white.online_chaos_elo + (32 * (whiteScore - whiteChaosExpected))));
        black.online_chaos_elo = Math.max(100, Math.round(black.online_chaos_elo + (32 * ((1 - whiteScore) - blackChaosExpected))));
        white.online_chaos_games += 1;
        black.online_chaos_games += 1;
        white[`online_chaos_${whiteResultField}`] += 1;
        black[`online_chaos_${blackResultField}`] += 1;
      }
      ratedGameRequests.push(requestBody);
      onlineGameHistory.push({
        id: requestBody.p_game_id,
        roomCode: requestBody.p_room_code,
        whiteId,
        blackId,
        result: whiteScore === 1 ? '1-0' : whiteScore === 0 ? '0-1' : '1/2-1/2',
        termination: requestBody.p_termination,
        pgn: requestBody.p_pgn,
        createdAt: new Date().toISOString(),
      });
      const ratingFields = (account) => ({
        username: account.username,
        online_elo: account.online_elo,
        online_games: account.online_games,
        online_chaos_elo: account.online_chaos_elo,
        online_chaos_games: account.online_chaos_games,
      });
      response.writeHead(200).end(JSON.stringify({
        white: ratingFields(white),
        black: ratingFields(black),
      }));
      return;
    }
    if (request.url?.startsWith('/auth/v1/admin/users/')) {
      if (request.headers.apikey !== 'test-service-role-key') {
        response.writeHead(401).end('{}');
        return;
      }
      const requestedId = request.url.split('/').pop();
      const account = [...authUsers.values()].find((candidate) => candidate.id === requestedId);
      response.writeHead(account ? 200 : 404).end(JSON.stringify(account
        ? { id: account.id, email: account.email }
        : { message: 'User not found' }));
      return;
    }
    if (request.url?.startsWith('/auth/v1/token?grant_type=password')) {
      let rawBody = '';
      for await (const chunk of request) rawBody += chunk;
      const credentials = JSON.parse(rawBody);
      const account = [...authUsers.entries()].find(([, candidate]) => (
        candidate.email === credentials.email && candidate.password === credentials.password
      ));
      response.writeHead(account ? 200 : 400).end(JSON.stringify(account
        ? {
          access_token: account[0],
          refresh_token: `test-refresh-${account[0]}`,
          user: { id: account[1].id, email: account[1].email, username: account[1].username },
        }
        : { message: 'Invalid login credentials' }));
      return;
    }
    if (request.method === 'DELETE' && request.url?.startsWith('/rest/v1/game_challenges')) {
      const url = new URL(request.url, 'http://localhost');
      const id = url.searchParams.get('id')?.replace(/^eq\./, '');
      const senderId = url.searchParams.get('sender_id')?.replace(/^eq\./, '');
      const status = url.searchParams.get('status')?.replace(/^eq\./, '');
      const index = socialChallenges.findIndex((entry) => (
        entry.id === id && entry.senderId === senderId && entry.status === status
      ));
      const removed = index >= 0 ? socialChallenges.splice(index, 1) : [];
      response.writeHead(200).end(JSON.stringify(removed.map((entry) => ({ id: entry.id }))));
      return;
    }
    if (request.url?.startsWith('/rest/v1/profiles')) {
      const url = new URL(request.url, 'http://localhost');
      const usernameKey = url.searchParams.get('username_key')?.slice(3);
      const selectedFields = url.searchParams.get('select');
      if (profileSchemaMissingOptionalColumns
        && selectedFields !== 'username'
        && selectedFields !== 'id'
        && selectedFields !== 'id,username'
        && selectedFields !== 'username_key') {
        response.writeHead(400).end(JSON.stringify({
          code: '42703',
          message: 'column country_code does not exist',
        }));
        return;
      }
      if (selectedFields === 'id,username,country_code,avatar_data,online_elo,online_games') {
        const search = url.searchParams.get('username')?.replace(/^ilike\.\*/, '').replace(/\*$/, '').toLowerCase() || '';
        const countryCode = url.searchParams.get('country_code')?.slice(3);
        const ratedOnly = url.searchParams.has('online_games');
        const members = [...authUsers.values()]
          .filter((account) => account.username.toLowerCase().includes(search))
          .filter((account) => !countryCode || account.country_code === countryCode)
          .filter((account) => !ratedOnly || account.online_games > 0)
          .sort((left, right) => url.searchParams.get('order') === 'online_elo.desc,username.asc'
            ? (right.online_elo - left.online_elo) || left.username.localeCompare(right.username)
            : left.username.localeCompare(right.username))
          .slice(0, Number(url.searchParams.get('limit')) || 50)
          .map((account) => ({
            id: account.id,
            username: account.username,
            country_code: account.country_code,
            avatar_data: account.avatar_data,
            online_elo: account.online_elo,
            online_games: account.online_games,
          }));
        response.writeHead(200).end(JSON.stringify(members));
        return;
      }
      if (selectedFields === 'id,username' && url.searchParams.has('username')) {
        const search = url.searchParams.get('username')?.replace(/^ilike\.\*/, '').replace(/\*$/, '').toLowerCase() || '';
        const members = [...authUsers.values()]
          .filter((account) => account.username.toLowerCase().includes(search))
          .sort((left, right) => left.username.localeCompare(right.username))
          .slice(0, 50)
          .map(({ id, username }) => ({ id, username }));
        response.writeHead(200).end(JSON.stringify(members));
        return;
      }
      if (usernameKey !== undefined) {
        if (selectedFields === 'id' && request.headers.apikey !== 'test-service-role-key') {
          response.writeHead(401).end('{}');
          return;
        }
        const account = [...authUsers.values()].find((candidate) => (
          candidate.username.toLowerCase() === usernameKey
        ));
        response.writeHead(200).end(JSON.stringify(account
          ? [selectedFields === 'id'
            ? { id: account.id }
            : selectedFields === 'username'
              ? { username: account.username }
            : {
              id: account.id,
              username: account.username,
              country_code: account.country_code,
              bio: account.bio,
              avatar_data: account.avatar_data,
              online_elo: account.online_elo,
              online_games: account.online_games,
              online_wins: account.online_wins,
              online_draws: account.online_draws,
              online_losses: account.online_losses,
              online_chaos_elo: account.online_chaos_elo,
              online_chaos_games: account.online_chaos_games,
              online_chaos_wins: account.online_chaos_wins,
              online_chaos_draws: account.online_chaos_draws,
              online_chaos_losses: account.online_chaos_losses,
            }]
          : []));
        return;
      }
      const requestedId = url.searchParams.get('id')?.slice(3);
      const profile = [...authUsers.values()].find((candidate) => candidate.id === requestedId);
      response.writeHead(200).end(JSON.stringify(profile
        ? selectedFields === 'username'
          ? [{ username: profile.username }]
          : selectedFields === 'username,country_code'
            ? [{ username: profile.username, country_code: profile.country_code }]
          : [{
            id: profile.id,
            username: profile.username,
            country_code: profile.country_code,
            bio: profile.bio,
            avatar_data: profile.avatar_data,
            online_elo: profile.online_elo,
            online_games: profile.online_games,
            online_wins: profile.online_wins,
            online_draws: profile.online_draws,
            online_losses: profile.online_losses,
            online_chaos_elo: profile.online_chaos_elo,
            online_chaos_games: profile.online_chaos_games,
            online_chaos_wins: profile.online_chaos_wins,
            online_chaos_draws: profile.online_chaos_draws,
            online_chaos_losses: profile.online_chaos_losses,
          }]
        : []));
      return;
    }
    response.writeHead(404).end('{}');
  });
  authServer.listen(0, '127.0.0.1');
  await once(authServer, 'listening');
  authUrl = `http://127.0.0.1:${authServer.address().port}`;

  const port = await findOpenPort();
  endpoint = `ws://127.0.0.1:${port}/ws`;
  serverProcess = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      OPENBOARD_PORT: String(port),
      OPENBOARD_ALLOWED_ORIGINS: 'https://*.github.io',
      OPENBOARD_TRUST_PROXY: 'true',
      SUPABASE_URL: authUrl,
      SUPABASE_ANON_KEY: 'test-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    },
    stdio: 'ignore',
  });
  await waitForServer(port);
});

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill('SIGTERM');
    await once(serverProcess, 'exit');
  }
  if (authServer?.listening) {
    authServer.close();
    await once(authServer, 'close');
  }
});

test('origin allowlist supports GitHub Pages subdomains and rejects unrelated websites', async () => {
  const pagesSocket = await connect('https://sample-user.github.io', 'PagesPlayer');
  pagesSocket.close();

  const rejectedSocket = new WebSocket(endpoint, { origin: 'https://example.com' });
  const [error] = await once(rejectedSocket, 'error');
  assert.match(error.message, /Unexpected server response: 403/);
});

test('database schema reserves usernames and keeps social data behind server-only RPCs', () => {
  const schema = readFileSync(path.resolve(__dirname, '../../supabase/schema.sql'), 'utf8');
  assert.match(schema, /username_key text not null unique/i);
  assert.match(schema, /country_code text check \(country_code is null or country_code ~ '\^\[A-Z\]\{2\}\$'\)/i);
  assert.match(schema, /after insert on auth\.users/i);
  assert.match(schema, /new\.raw_user_meta_data\s*->>\s*'username'/i);
  assert.match(schema, /new\.raw_user_meta_data\s*->>\s*'country_code'/i);
  assert.match(schema, /lower\(requested_username\)/i);
  assert.match(schema, /v_user_low uuid/i);
  assert.match(schema, /friendship\.user_low = v_user_low/i);
  assert.match(schema, /update public\.profiles as profile[\s\S]*profile\.country_code is null[\s\S]*raw_user_meta_data[\s\S]*country_code/i);
  assert.match(schema, /raise exception 'username_taken'/i);
  assert.doesNotMatch(schema, /new\.email_confirmed_at is null/i);
  assert.match(schema, /from auth\.users as users[\s\S]*on conflict do nothing/i);
  assert.match(schema, /create table if not exists public\.friend_requests/i);
  assert.match(schema, /create table if not exists public\.friendships/i);
  assert.match(schema, /create table if not exists public\.direct_messages/i);
  assert.match(schema, /create table if not exists public\.online_game_history/i);
  assert.match(schema, /alter table public\.direct_messages enable row level security/i);
  assert.match(schema, /revoke all on public\.friend_requests, public\.friendships, public\.direct_messages, public\.user_blocks, public\.game_challenges, public\.online_game_history from public, anon, authenticated/i);
  assert.match(schema, /grant execute on function public\.openboard_social_overview\(uuid\) to service_role/i);
  assert.match(schema, /openboard_create_game_challenge\(\s*p_sender_id uuid,\s*p_username_key text,\s*p_challenge_type text/i);
  assert.match(schema, /openboard_respond_game_challenge\(\s*p_user_id uuid,\s*p_challenge_id uuid,\s*p_accept boolean\s*\)/i);
  assert.match(schema, /openboard_load_online_game_history\(p_user_id uuid\)/i);
  assert.match(schema, /grant execute on function public\.openboard_send_direct_message\(uuid, text, text\) to service_role/i);
  assert.match(schema, /online_elo integer not null default 1200/i);
  assert.match(schema, /online_chaos_elo integer not null default 1200/i);
  assert.match(schema, /openboard_set_profile_country\(p_user_id uuid, p_country_code text\)/i);
  assert.match(schema, /openboard_update_profile\(/i);
  assert.match(schema, /openboard_block_user\(/i);
});

test('online actions require an account and use its reserved username without email verification', async () => {
  const anonymous = await new WebSocket(endpoint);
  await once(anonymous, 'open');
  const denied = await request(anonymous, { type: 'list-public-rooms' });
  assert.equal(denied.type, 'error');
  assert.match(denied.message, /sign in to your openboard account/i);
  anonymous.close();

  const token = createAccount('Unverified', false);
  const unverified = await new WebSocket(endpoint);
  await once(unverified, 'open');
  const authAccepted = await request(unverified, { type: 'authenticate', accessToken: token });
  assert.deepEqual(authAccepted, { type: 'authenticated', username: 'Unverified' });
  unverified.close();

  const host = await connect(undefined, 'ReservedOwner');
  try {
    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Sunday Chess',
      name: 'StolenName',
    });
    assert.equal(created.type, 'room-created');
    assert.equal(created.lobbyName, 'Sunday Chess');
    const browser = await connect(undefined, 'VerifiedJoiner');
    try {
      const listing = await request(browser, { type: 'list-public-rooms' });
      assert.deepEqual(listing.rooms, [{
        code: created.code,
        name: 'Sunday Chess',
        host: 'ReservedOwner',
        variantLabel: 'Standard chess',
        hostOnline: true,
        locked: false,
        inProgress: false,
        joinable: true,
        isYourGame: false,
        canJoin: true,
        canWatch: true,
        spectators: 0,
      }]);
    } finally {
      browser.close();
    }
  } finally {
    host.close();
  }
});

test('username sign-in returns an auth session without disclosing the account email', async () => {
  const token = createAccount('UsernameLogin');
  const endpointUrl = new URL(endpoint);
  endpointUrl.protocol = 'http:';
  endpointUrl.pathname = '/auth/username';
  endpointUrl.search = '';
  endpointUrl.hash = '';

  const result = await postJson(endpointUrl, {
    username: 'uSeRnAmElOgIn',
    password: 'test-password-123',
  });
  assert.equal(result.status, 200);
  assert.equal(result.headers['access-control-allow-origin'], 'https://sample-user.github.io');
  assert.equal(result.body.access_token, token);
  assert.ok(result.body.refresh_token);
  assert.equal(JSON.stringify(result.body).includes('@example.test'), false);

  const authenticatedSocket = await connectWithAccessToken(token, 'UsernameLogin');
  authenticatedSocket.close();

  const invalidPassword = await postJson(endpointUrl, {
    username: 'UsernameLogin',
    password: 'incorrect-password',
  });
  assert.equal(invalidPassword.status, 401);
  assert.deepEqual(invalidPassword.body, { message: 'Invalid username or password.' });

  const unknownAccount = await postJson(endpointUrl, {
    username: 'UnknownUser',
    password: 'test-password-123',
  });
  assert.equal(unknownAccount.status, 401);
  assert.deepEqual(unknownAccount.body, { message: 'Invalid username or password.' });
});

test('signup derives and stores an approximate country code from the request IP', async () => {
  const signupUrl = new URL(endpoint);
  signupUrl.protocol = 'http:';
  signupUrl.pathname = '/auth/signup';
  signupUrl.search = '';
  signupUrl.hash = '';

  const redirectTo = 'https://sample-user.github.io/OpenBoard-Chess/';
  const result = await postJson(signupUrl, {
    username: 'GeoProfile',
    email: 'geo@example.test',
    password: 'secure-password-123',
    countryCode: 'ZZ',
    redirectTo,
  }, 'https://sample-user.github.io', { 'x-forwarded-for': '8.8.8.8, 1.1.1.1' });
  assert.equal(result.status, 200);
  assert.equal(signupRequests.at(-1).username, 'GeoProfile');
  assert.equal(signupRequests.at(-1).countryCode, 'US');
  assert.equal(signupRequests.at(-1).redirectTo, redirectTo);

  const rejectedRedirect = await postJson(signupUrl, {
    username: 'UnsafeRedirect',
    email: 'unsafe@example.test',
    password: 'secure-password-123',
    redirectTo: 'https://example.com/',
  });
  assert.equal(rejectedRedirect.status, 400);
  assert.match(rejectedRedirect.body.message, /confirmation destination/i);

  const profileUrl = new URL(endpoint);
  profileUrl.protocol = 'http:';
  profileUrl.pathname = '/profiles/geoprofile';
  profileUrl.search = '';
  profileUrl.hash = '';
  const profile = await getJson(profileUrl);
  assert.equal(profile.body.countryCode, 'US');
});

test('account throttling separates clients and signup traffic from sign-in traffic', async () => {
  const endpointUrl = new URL(endpoint);
  endpointUrl.protocol = 'http:';
  endpointUrl.pathname = '/auth/signup';
  endpointUrl.search = '';
  endpointUrl.hash = '';
  const requestOptions = { 'x-forwarded-for': '198.51.100.40' };
  const invalidSignup = {
    username: 'RateLimited',
    email: 'not-an-email',
    password: 'secure-password-123',
    redirectTo: 'https://sample-user.github.io/OpenBoard-Chess/',
  };

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const result = await postJson(endpointUrl, invalidSignup, 'https://sample-user.github.io', requestOptions);
    assert.equal(result.status, 400);
  }
  const blockedSignup = await postJson(endpointUrl, invalidSignup, 'https://sample-user.github.io', requestOptions);
  assert.equal(blockedSignup.status, 429);
  assert.ok(Number(blockedSignup.headers['retry-after']) > 0);
  assert.equal(blockedSignup.headers['access-control-expose-headers'], 'Retry-After');

  const usernameUrl = new URL(endpointUrl);
  usernameUrl.pathname = '/auth/username';
  const signIn = await postJson(usernameUrl, {
    username: 'UnknownRateLimited',
    password: 'secure-password-123',
  }, 'https://sample-user.github.io', requestOptions);
  assert.equal(signIn.status, 401);

  const anotherClient = await postJson(endpointUrl, invalidSignup, 'https://sample-user.github.io', {
    'x-forwarded-for': '198.51.100.41',
  });
  assert.equal(anotherClient.status, 400);
});

test('country codes appear beside account names in lobbies, games, and chat', async () => {
  const hostToken = createAccount('CountryHost', false, 'US');
  const guestToken = createAccount('CountryGuest', false, 'GB');
  const host = await connectWithAccessToken(hostToken, 'CountryHost');
  const guest = await connectWithAccessToken(guestToken, 'CountryGuest');

  try {
    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Country test',
    });
    assert.equal(created.countryCode, 'US');

    const listing = await request(guest, { type: 'list-public-rooms' });
    assert.equal(listing.rooms[0].hostCountryCode, 'US');

    const hostGamePromise = waitForMessage(host, (message) => message.type === 'game-start');
    const guestGame = await request(guest, { type: 'join-public-room', code: created.code });
    const hostGame = await hostGamePromise;
    assert.deepEqual(hostGame.playerCountries, { w: 'US', b: 'GB' });
    assert.deepEqual(guestGame.playerCountries, { w: 'US', b: 'GB' });

    const chatPromise = waitForMessage(guest, (message) => (
      message.type === 'chat-message' && message.text === 'Hello'
    ));
    host.send(JSON.stringify({ type: 'chat-send', text: 'Hello' }));
    assert.equal((await chatPromise).countryCode, 'US');

    const joinedListing = await request(guest, { type: 'list-public-rooms' });
    assert.equal(joinedListing.rooms[0].opponentCountryCode, 'GB');
  } finally {
    host.close();
    guest.close();
  }
});

test('public player profiles show online ratings but never expose account emails', async () => {
  const token = createAccount('PublicProfileOwner', false, 'CA');
  const profileUrl = new URL(endpoint);
  profileUrl.protocol = 'http:';
  profileUrl.pathname = '/profiles/publicprofileowner';
  profileUrl.search = '';
  profileUrl.hash = '';

  const publicProfile = await getJson(profileUrl);
  assert.equal(publicProfile.status, 200);
  assert.deepEqual(publicProfile.body, {
    id: authUsers.get(token).id,
    username: 'PublicProfileOwner',
    countryCode: 'CA',
    onlineElo: 1200,
    onlineGames: 0,
    onlineWins: 0,
    onlineDraws: 0,
    onlineLosses: 0,
    onlineChaosElo: 1200,
    onlineChaosGames: 0,
    onlineChaosWins: 0,
    onlineChaosDraws: 0,
    onlineChaosLosses: 0,
  });
  assert.equal(JSON.stringify(publicProfile.body).includes('@example.test'), false);
  const viewedOwnProfile = await getJson(profileUrl, token);
  assert.equal(viewedOwnProfile.status, 200);
  assert.equal(viewedOwnProfile.body.isOwnProfile, true);
  const otherToken = createAccount('OtherProfileViewer');
  const viewedOtherProfile = await getJson(profileUrl, otherToken);
  assert.equal(viewedOtherProfile.status, 200);
  assert.equal(viewedOtherProfile.body.isOwnProfile, false);

  const privateProfileUrl = new URL(endpoint);
  privateProfileUrl.protocol = 'http:';
  privateProfileUrl.pathname = '/profile/me';
  privateProfileUrl.search = '';
  privateProfileUrl.hash = '';
  assert.equal((await getJson(privateProfileUrl)).status, 401);
  const ownProfile = await getJson(privateProfileUrl, token);
  assert.equal(ownProfile.status, 200);
  assert.equal(ownProfile.body.isOwnProfile, true);
  assert.equal(ownProfile.body.username, 'PublicProfileOwner');
  assert.equal(ownProfile.body.countryCode, 'CA');
  assert.equal(ownProfile.body.bio || '', '');
  assert.equal(JSON.stringify(ownProfile.body).includes('@example.test'), false);

  const updatedCountry = await patchJson(privateProfileUrl, {
    countryCode: 'GB',
    bio: 'A new player learning chess.',
    avatarData: 'data:image/webp;base64,SGVsbG8=',
  }, token);
  assert.equal(updatedCountry.status, 200);
  assert.equal(updatedCountry.body.countryCode, 'GB');
  assert.equal(updatedCountry.body.bio, 'A new player learning chess.');
  assert.equal(updatedCountry.body.avatarData, 'data:image/webp;base64,SGVsbG8=');
  const updatedPublicProfile = await getJson(profileUrl);
  assert.equal(updatedPublicProfile.body.countryCode, 'GB');
  assert.equal(updatedPublicProfile.body.bio, 'A new player learning chess.');
  assert.equal(updatedPublicProfile.body.avatarData, 'data:image/webp;base64,SGVsbG8=');

  const invalidAvatar = await patchJson(privateProfileUrl, { avatarData: 'javascript:alert(1)' }, token);
  assert.equal(invalidAvatar.status, 400);
});

test('community members directory returns public accounts with real rating and country filters', async () => {
  const firstToken = createAccount('MemberNorth', false, 'CA');
  const secondToken = createAccount('MemberSouth', false, 'US');
  createAccount('MemberUnrated', false, 'CA');
  Object.assign(authUsers.get(firstToken), { online_elo: 1512, online_games: 12, avatar_data: 'data:image/webp;base64,SGVsbG8=' });
  Object.assign(authUsers.get(secondToken), { online_elo: 1830, online_games: 37 });

  const membersUrl = new URL(endpoint);
  membersUrl.protocol = 'http:';
  membersUrl.pathname = '/community/members';
  membersUrl.search = '';
  membersUrl.hash = '';
  membersUrl.searchParams.set('search', 'Member');
  const directory = await getJson(membersUrl);
  assert.equal(directory.status, 200);
  assert.equal(directory.body.ratingsAvailable, true);
  assert.deepEqual(directory.body.members.map((member) => member.username), [
    'MemberNorth',
    'MemberSouth',
    'MemberUnrated',
  ]);
  assert.equal(directory.body.members[0].onlineElo, 1512);
  assert.equal(directory.body.members[0].countryCode, 'CA');
  assert.equal(directory.body.members[0].avatarData, 'data:image/webp;base64,SGVsbG8=');
  assert.equal(directory.body.members[2].onlineElo, null);
  assert.equal(JSON.stringify(directory.body).includes('@example.test'), false);

  membersUrl.searchParams.set('search', 'Member');
  membersUrl.searchParams.set('country', 'CA');
  membersUrl.searchParams.set('rated', 'true');
  membersUrl.searchParams.set('sort', 'rating');
  const filtered = await getJson(membersUrl);
  assert.equal(filtered.status, 200);
  assert.deepEqual(filtered.body.members.map((member) => member.username), ['MemberNorth']);

  membersUrl.searchParams.set('search', 'Member*');
  const invalid = await getJson(membersUrl);
  assert.equal(invalid.status, 400);
});

test('completed online games update both player ratings and records exactly once', async () => {
  const whiteToken = createAccount('RatingWhite');
  const blackToken = createAccount('RatingBlack');
  const white = await connectWithAccessToken(whiteToken, 'RatingWhite');
  const black = await connectWithAccessToken(blackToken, 'RatingBlack');
  const variant = {
    boardSize: 8,
    noDraws: true,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'star-piece',
      name: 'Star',
      symbol: 'S',
      replaces: 'n',
      color: 'both',
      movements: ['q'],
    }],
  };
  const initialPieceIds = { b1: 'star-piece' };
  try {
    const room = await request(white, {
      type: 'create-room',
      lobbyName: 'Rated game',
      variant,
      initialPieceIds,
    });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackStart = request(black, { type: 'join-room', code: room.code });
    await Promise.all([whiteStart, blackStart]);

    const whiteMove = waitForMessage(white, (message) => message.type === 'move');
    const blackMove = waitForMessage(black, (message) => message.type === 'move');
    white.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
    await Promise.all([whiteMove, blackMove]);

    const whiteResigned = waitForMessage(white, (message) => message.type === 'resigned');
    const whiteUpdated = waitForMessage(white, (message) => message.type === 'rating-updated');
    const blackUpdated = waitForMessage(black, (message) => message.type === 'rating-updated');
    black.send(JSON.stringify({ type: 'resign' }));
    await Promise.all([whiteResigned, whiteUpdated, blackUpdated]);

    const whiteProfileUrl = new URL(endpoint);
    whiteProfileUrl.protocol = 'http:';
    whiteProfileUrl.pathname = '/profiles/ratingwhite';
    const blackProfileUrl = new URL(whiteProfileUrl);
    blackProfileUrl.pathname = '/profiles/ratingblack';
    const [whiteProfile, blackProfile] = await Promise.all([
      getJson(whiteProfileUrl),
      getJson(blackProfileUrl),
    ]);
    assert.equal(whiteProfile.body.onlineElo, 1216);
    assert.equal(whiteProfile.body.onlineGames, 1);
    assert.equal(whiteProfile.body.onlineWins, 1);
    assert.equal(whiteProfile.body.onlineChaosElo, 1200);
    assert.equal(whiteProfile.body.onlineChaosGames, 0);
    assert.equal(blackProfile.body.onlineElo, 1184);
    assert.equal(blackProfile.body.onlineGames, 1);
    assert.equal(blackProfile.body.onlineChaosGames, 0);
    assert.equal(blackProfile.body.onlineLosses, 1);
    assert.equal(ratedGameRequests.length, 1);
    assert.equal(ratedGameRequests[0].p_chaos, false);
    assert.equal(ratedGameRequests[0].p_room_code, room.code);
    assert.match(ratedGameRequests[0].p_game_id, /^[0-9a-f-]{36}$/i);
    assert.match(ratedGameRequests[0].p_pgn, /e4/);
    const variantTag = ratedGameRequests[0].p_pgn.match(/^\[OpenboardVariant "([^"]+)"\]$/m);
    assert.ok(variantTag, 'rated game history should retain its custom variant definition');
    assert.deepEqual(JSON.parse(decodeURIComponent(variantTag[1])), variant);
    const pieceIdsTag = ratedGameRequests[0].p_pgn.match(/^\[OpenboardPieceIds "([^"]+)"\]$/m);
    assert.ok(pieceIdsTag, 'rated game history should retain custom piece placement identities');
    assert.deepEqual(JSON.parse(decodeURIComponent(pieceIdsTag[1])), initialPieceIds);
    assert.equal(ratedGameRequests[0].p_termination, 'resignation');
    const whiteHistory = await getJson(socialUrl('/social/history/online'), whiteToken);
    assert.equal(whiteHistory.status, 200);
    assert.equal(whiteHistory.body[0].opponentUsername, 'RatingBlack');
    assert.equal(whiteHistory.body[0].result, '1-0');
    assert.equal(whiteHistory.body[0].playerColor, 'w');
    assert.match(whiteHistory.body[0].pgn, /e4/);
    assert.match(whiteHistory.body[0].pgn, /^\[OpenboardVariant "/m);
  } finally {
    white.close();
    black.close();
  }
});

test('completed Chaos Chess games update separate Chaos Elo ratings', async () => {
  const whiteToken = createAccount('ChaosRatingWhite');
  const blackToken = createAccount('ChaosRatingBlack');
  const white = await connectWithAccessToken(whiteToken, 'ChaosRatingWhite');
  const black = await connectWithAccessToken(blackToken, 'ChaosRatingBlack');
  const chaosFen = '5r3k2r5/18/18/18/18/9p8/18/18/18/18/18/18/9P8/18/18/18/18/5R3K2R5 w KQkq - 0 1';
  const chaosVariant = {
    boardSize: 18,
    noDraws: false,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'chaos-unit0',
      name: 'Chaos Unit 0',
      symbol: 'R',
      replaces: 'r',
      color: 'both',
      movements: ['r'],
      studio: {
        vectors: [
          { dx: 1, dy: 0, mode: 'both' },
          { dx: -1, dy: 0, mode: 'both' },
          { dx: 0, dy: 1, mode: 'both' },
          { dx: 0, dy: -1, mode: 'both' },
        ],
        movementType: 'slide',
        captureMode: 'both',
        range: 3,
        mirror: false,
        jump: false,
        promotion: false,
        projectile: false,
        infection: false,
        infectionArea: 'square',
        crush: false,
      },
    }],
  };
  try {
    const room = await request(white, {
      type: 'create-room',
      lobbyName: 'Rated Chaos game',
      variant: chaosVariant,
      initialFen: chaosFen,
      initialPieceIds: { f1: 'chaos-unit0', m18: 'chaos-unit0' },
    });
    assert.equal(room.type, 'room-created', room.message);
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackStart = request(black, { type: 'join-room', code: room.code });
    await Promise.all([whiteStart, blackStart]);

    const whiteMove = waitForMessage(white, (message) => message.type === 'move');
    const blackMove = waitForMessage(black, (message) => message.type === 'move');
    white.send(JSON.stringify({ type: 'move', from: 'f1', to: 'f4' }));
    await Promise.all([whiteMove, blackMove]);

    const whiteResigned = waitForMessage(white, (message) => message.type === 'resigned');
    const whiteUpdated = waitForMessage(white, (message) => message.type === 'rating-updated');
    const blackUpdated = waitForMessage(black, (message) => message.type === 'rating-updated');
    black.send(JSON.stringify({ type: 'resign' }));
    await Promise.all([whiteResigned, whiteUpdated, blackUpdated]);

    const whiteProfileUrl = new URL(endpoint);
    whiteProfileUrl.protocol = 'http:';
    whiteProfileUrl.pathname = '/profiles/chaosratingwhite';
    const blackProfileUrl = new URL(whiteProfileUrl);
    blackProfileUrl.pathname = '/profiles/chaosratingblack';
    const [whiteProfile, blackProfile] = await Promise.all([
      getJson(whiteProfileUrl),
      getJson(blackProfileUrl),
    ]);
    assert.equal(whiteProfile.body.onlineElo, 1216);
    assert.equal(whiteProfile.body.onlineGames, 1);
    assert.equal(whiteProfile.body.onlineChaosElo, 1216);
    assert.equal(whiteProfile.body.onlineChaosGames, 1);
    assert.equal(whiteProfile.body.onlineChaosWins, 1);
    assert.equal(blackProfile.body.onlineElo, 1184);
    assert.equal(blackProfile.body.onlineChaosElo, 1184);
    assert.equal(blackProfile.body.onlineChaosGames, 1);
    assert.equal(blackProfile.body.onlineChaosLosses, 1);
    assert.equal(ratedGameRequests.at(-1).p_chaos, true);
  } finally {
    white.close();
    black.close();
  }
});

test('unplayed online games do not change player ratings', async () => {
  const whiteToken = createAccount('UnplayedWhite');
  const blackToken = createAccount('UnplayedBlack');
  const white = await connectWithAccessToken(whiteToken, 'UnplayedWhite');
  const black = await connectWithAccessToken(blackToken, 'UnplayedBlack');
  const ratingRequestCount = ratedGameRequests.length;
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Unplayed game' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackStart = request(black, { type: 'join-room', code: room.code });
    await Promise.all([whiteStart, blackStart]);

    const notRated = waitForMessage(white, (message) => message.type === 'rating-not-counted');
    const blackResigned = waitForMessage(black, (message) => message.type === 'resigned');
    black.send(JSON.stringify({ type: 'resign' }));
    await Promise.all([notRated, blackResigned]);
    assert.equal(ratedGameRequests.length, ratingRequestCount);
  } finally {
    white.close();
    black.close();
  }
});

test('completed players must both agree to rematch and alternate colors without overwriting results', async () => {
  const whiteToken = createAccount('RematchPlayerOne', false, 'US');
  const blackToken = createAccount('RematchPlayerTwo', false, 'CA');
  authUsers.get(whiteToken).online_elo = 1447;
  authUsers.get(whiteToken).online_games = 4;
  authUsers.get(blackToken).online_elo = 1315;
  authUsers.get(blackToken).online_games = 2;
  const white = await connectWithAccessToken(whiteToken, 'RematchPlayerOne');
  const black = await connectWithAccessToken(blackToken, 'RematchPlayerTwo');
  const resultCount = ratedGameRequests.length;
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Rematch room' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackStart = request(black, { type: 'join-room', code: room.code });
    const [whiteInitial, blackInitial] = await Promise.all([whiteStart, blackStart]);
    assert.deepEqual(whiteInitial.playerProfiles, blackInitial.playerProfiles);
    assert.deepEqual(whiteInitial.playerProfiles.w, {
      id: authUsers.get(whiteToken).id,
      username: 'RematchPlayerOne',
      countryCode: 'US',
      onlineElo: 1447,
    });
    assert.deepEqual(whiteInitial.playerProfiles.b, {
      id: authUsers.get(blackToken).id,
      username: 'RematchPlayerTwo',
      countryCode: 'CA',
      onlineElo: 1315,
    });

    const firstMoveWhite = waitForMessage(white, (message) => message.type === 'move');
    const firstMoveBlack = waitForMessage(black, (message) => message.type === 'move');
    white.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
    await Promise.all([firstMoveWhite, firstMoveBlack]);

    const whiteResigned = waitForMessage(white, (message) => message.type === 'resigned');
    const blackResigned = waitForMessage(black, (message) => message.type === 'resigned');
    const oldGameEnded = waitForMessage(white, (message) => message.type === 'game-ended');
    const firstRatingSaved = waitForMessage(white, (message) => message.type === 'rating-updated');
    black.send(JSON.stringify({ type: 'resign' }));
    const [, , endedGame, updatedRatings] = await Promise.all([whiteResigned, blackResigned, oldGameEnded, firstRatingSaved]);
    const originalGameId = endedGame.gameId;
    assert.ok(Number.isInteger(updatedRatings.playerProfiles.w.onlineElo));
    assert.ok(Number.isInteger(updatedRatings.playerProfiles.b.onlineElo));
    const oldPgn = ratedGameRequests.at(-1).p_pgn;
    assert.match(oldPgn, /e4/);

    let offerToBlack = waitForMessage(black, (message) => message.type === 'rematch-offered');
    const requested = await sendAndWait(white, {
      type: 'rematch-request',
      gameId: originalGameId,
    }, (message) => message.type === 'rematch-waiting');
    let offer = await offerToBlack;
    assert.equal(requested.requestId, offer.requestId);
    assert.equal(offer.gameId, originalGameId);

    const cancelledByRequester = waitForMessage(white, (message) => message.type === 'rematch-request-cancelled');
    const cancelledForOpponent = waitForMessage(black, (message) => message.type === 'rematch-cancelled');
    white.send(JSON.stringify({
      type: 'rematch-cancel',
      requestId: requested.requestId,
      gameId: originalGameId,
    }));
    await Promise.all([cancelledByRequester, cancelledForOpponent]);
    offerToBlack = waitForMessage(black, (message) => message.type === 'rematch-offered');
    const requestAgain = await sendAndWait(white, {
      type: 'rematch-request',
      gameId: originalGameId,
    }, (message) => message.type === 'rematch-waiting');
    offer = await offerToBlack;
    assert.notEqual(requestAgain.requestId, requested.requestId);

    const duplicate = await request(white, { type: 'rematch-request', gameId: originalGameId });
    assert.equal(duplicate.type, 'error');

    const whiteAccepted = waitForMessage(white, (message) => message.type === 'rematch-accepted');
    const blackAccepted = waitForMessage(black, (message) => message.type === 'rematch-accepted');
    const whiteRematch = waitForMessage(white, (message) => message.type === 'game-start' && message.rematch);
    const blackRematch = waitForMessage(black, (message) => message.type === 'game-start' && message.rematch);
    black.send(JSON.stringify({
      type: 'rematch-response',
      requestId: requestAgain.requestId,
      gameId: originalGameId,
      accept: true,
    }));
    await Promise.all([whiteAccepted, blackAccepted]);
    const [whitePosition, blackPosition] = await Promise.all([whiteRematch, blackRematch]);
    assert.equal(whitePosition.color, 'b');
    assert.equal(blackPosition.color, 'w');
    assert.equal(whitePosition.playerProfiles.w.id, authUsers.get(blackToken).id);
    assert.equal(whitePosition.playerProfiles.b.id, authUsers.get(whiteToken).id);
    assert.equal(whitePosition.playerProfiles.w.username, 'RematchPlayerTwo');
    assert.equal(whitePosition.playerProfiles.b.username, 'RematchPlayerOne');
    assert.equal(whitePosition.playerProfiles.w.onlineElo, updatedRatings.playerProfiles.b.onlineElo);
    assert.equal(whitePosition.playerProfiles.b.onlineElo, updatedRatings.playerProfiles.w.onlineElo);
    assert.equal(whitePosition.fen, blackPosition.fen);
    assert.deepEqual(whitePosition.moves, []);
    assert.notEqual(whitePosition.gameId, originalGameId);
    assert.equal(ratedGameRequests.length, resultCount + 1);
    assert.equal(ratedGameRequests.at(-1).p_pgn, oldPgn);

    const secondMove = waitForMessage(black, (message) => message.type === 'move');
    const secondMovePeer = waitForMessage(white, (message) => message.type === 'move');
    black.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
    await Promise.all([secondMove, secondMovePeer]);
    const secondResign = waitForMessage(white, (message) => message.type === 'resigned');
    const secondResignPeer = waitForMessage(black, (message) => message.type === 'resigned');
    const secondRatingSaved = waitForMessage(black, (message) => message.type === 'rating-updated');
    white.send(JSON.stringify({ type: 'resign' }));
    await Promise.all([secondResign, secondResignPeer, secondRatingSaved]);

    const secondOffer = waitForMessage(white, (message) => message.type === 'rematch-offered');
    const secondRequest = await sendAndWait(black, {
      type: 'rematch-request',
      gameId: blackPosition.gameId,
    }, (message) => message.type === 'rematch-waiting');
    assert.equal((await secondOffer).requestId, secondRequest.requestId);
    const declined = waitForMessage(black, (message) => message.type === 'rematch-declined');
    const declineConfirmed = waitForMessage(white, (message) => message.type === 'rematch-declined-confirmed');
    white.send(JSON.stringify({
      type: 'rematch-response',
      requestId: secondRequest.requestId,
      gameId: blackPosition.gameId,
      accept: false,
    }));
    await Promise.all([declined, declineConfirmed]);
    assert.equal(ratedGameRequests.length, resultCount + 2);
  } finally {
    white.close();
    black.close();
  }
});

test('a pending rematch is cancelled when a player returns to menu or disconnects', async () => {
  const cases = [
    { leaving: 'menu', expected: 'opponent-returned-to-menu' },
    { leaving: 'disconnect', expected: 'rematch-opponent-disconnected' },
  ];
  for (const [index, scenario] of cases.entries()) {
    const white = await connect(undefined, `RematchLeaveWhite${index}`);
    const black = await connect(undefined, `RematchLeaveBlack${index}`);
    try {
      const room = await request(white, { type: 'create-room', lobbyName: 'Rematch departure' });
      const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
      const [initialPosition] = await Promise.all([
        whiteStart,
        request(black, { type: 'join-room', code: room.code }),
      ]);
      const whiteResigned = waitForMessage(white, (message) => message.type === 'resigned');
      const blackResigned = waitForMessage(black, (message) => message.type === 'resigned');
      white.send(JSON.stringify({ type: 'resign' }));
      await Promise.all([whiteResigned, blackResigned]);
      const offer = waitForMessage(black, (message) => message.type === 'rematch-offered');
      const requestSent = await sendAndWait(white, {
        type: 'rematch-request',
        gameId: initialPosition.gameId,
      }, (message) => message.type === 'rematch-waiting');
      const rematch = await offer;
      assert.equal(requestSent.requestId, rematch.requestId);
      const departure = waitForMessage(black, (message) => message.type === scenario.expected);
      if (scenario.leaving === 'menu') {
        await request(white, { type: 'leave-room' });
      } else {
        white.close();
      }
      await departure;
    } finally {
      white.close();
      black.close();
    }
  }
});

test('a rematch requested after the opponent returns to the menu appears in their inbox and can be accepted', async () => {
  const whiteToken = createAccount('InboxRematchSender');
  const blackToken = createAccount('InboxRematchRecipient');
  const white = await connectWithAccessToken(whiteToken, 'InboxRematchSender');
  const black = await connectWithAccessToken(blackToken, 'InboxRematchRecipient');
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Inbox rematch' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    await Promise.all([
      whiteStart,
      request(black, { type: 'join-room', code: room.code }),
    ]);

    const whiteEnded = waitForMessage(white, (message) => message.type === 'game-ended');
    const blackEnded = waitForMessage(black, (message) => message.type === 'game-ended');
    white.send(JSON.stringify({ type: 'resign' }));
    const [whiteResult] = await Promise.all([whiteEnded, blackEnded]);

    const opponentReturned = waitForMessage(white, (message) => message.type === 'opponent-returned-to-menu');
    await request(black, { type: 'leave-room' });
    await opponentReturned;

    const requestId = await sendAndWait(white, {
      type: 'rematch-request',
      gameId: whiteResult.gameId,
    }, (message) => message.type === 'rematch-waiting');
    const inbox = await getJson(socialUrl('/social/overview'), blackToken);
    const challenge = inbox.body.challengeNotifications.find((item) => item.challengeType === 'rematch');
    assert.ok(challenge);
    assert.equal(challenge.isIncoming, true);
    assert.equal(challenge.status, 'pending');
    assert.equal(challenge.roomCode, room.code);

    const returnedToGame = waitForMessage(black, (message) => message.type === 'game-start');
    const offer = waitForMessage(black, (message) => message.type === 'rematch-offered');
    black.send(JSON.stringify({ type: 'join-room', code: room.code }));
    await returnedToGame;
    const receivedOffer = await offer;
    assert.equal(receivedOffer.requestId, requestId.requestId);
    assert.equal(receivedOffer.challengeId, challenge.id);

    const whiteAccepted = waitForMessage(white, (message) => message.type === 'rematch-accepted');
    const blackAccepted = waitForMessage(black, (message) => message.type === 'rematch-accepted');
    black.send(JSON.stringify({
      type: 'rematch-response',
      requestId: receivedOffer.requestId,
      gameId: receivedOffer.gameId,
      accept: true,
    }));
    await Promise.all([whiteAccepted, blackAccepted]);
    assert.equal(socialChallenges.find((item) => item.id === challenge.id).status, 'accepted');
  } finally {
    white.close();
    black.close();
  }
});

test('a failed inbox rematch explains when the social database schema is missing', async () => {
  const whiteToken = createAccount('MissingSchemaSender');
  const blackToken = createAccount('MissingSchemaRecipient');
  const white = await connectWithAccessToken(whiteToken, 'MissingSchemaSender');
  const black = await connectWithAccessToken(blackToken, 'MissingSchemaRecipient');
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Missing rematch schema' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    await Promise.all([
      whiteStart,
      request(black, { type: 'join-room', code: room.code }),
    ]);

    const whiteEnded = waitForMessage(white, (message) => message.type === 'game-ended');
    const blackEnded = waitForMessage(black, (message) => message.type === 'game-ended');
    white.send(JSON.stringify({ type: 'resign' }));
    const [result] = await Promise.all([whiteEnded, blackEnded]);
    const opponentReturned = waitForMessage(white, (message) => message.type === 'opponent-returned-to-menu');
    await request(black, { type: 'leave-room' });
    await opponentReturned;

    socialSchemaMissing = true;
    const rejected = await sendAndWait(white, {
      type: 'rematch-request',
      gameId: result.gameId,
    }, (message) => message.type === 'error');
    assert.match(rejected.message, /run supabase\/schema\.sql/i);
  } finally {
    socialSchemaMissing = false;
    white.close();
    black.close();
  }
});

test('online player profiles omit the default rating for accounts with no rated games', async () => {
  const white = await connect(undefined, 'UnratedWhite');
  const black = await connect(undefined, 'UnratedBlack');
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Unrated profile test' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackStart = request(black, { type: 'join-room', code: room.code });
    const [whiteGame, blackGame] = await Promise.all([whiteStart, blackStart]);
    assert.deepEqual(whiteGame.playerProfiles, blackGame.playerProfiles);
    assert.equal(whiteGame.playerProfiles.w.username, 'UnratedWhite');
    assert.equal(whiteGame.playerProfiles.b.username, 'UnratedBlack');
    assert.equal(whiteGame.playerProfiles.w.onlineElo, null);
    assert.equal(whiteGame.playerProfiles.b.onlineElo, null);
    assert.equal(whiteGame.playerProfiles.w.countryCode, null);
    assert.equal(whiteGame.playerProfiles.b.countryCode, null);
  } finally {
    white.close();
    black.close();
  }
});

test('checkmate ends the online room and rejects further moves', async () => {
  const white = await connect(undefined, 'MateTestWhite');
  const black = await connect(undefined, 'MateTestBlack');
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Checkmate test' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    await Promise.all([
      whiteStart,
      request(black, { type: 'join-room', code: room.code }),
    ]);

    const line = [
      [white, 'f2', 'f3'],
      [black, 'e7', 'e5'],
      [white, 'g2', 'g4'],
    ];
    for (const [socket, from, to] of line) {
      const peer = socket === white ? black : white;
      const ownMove = waitForMessage(socket, (message) => message.type === 'move');
      const peerMove = waitForMessage(peer, (message) => message.type === 'move');
      socket.send(JSON.stringify({ type: 'move', from, to }));
      await Promise.all([ownMove, peerMove]);
    }

    const whiteMate = waitForMessage(white, (message) => message.type === 'game-ended');
    const blackMate = waitForMessage(black, (message) => message.type === 'game-ended');
    const whiteFinish = waitForMessage(white, (message) => message.type === 'move'
      && message.gameOver);
    const blackFinish = waitForMessage(black, (message) => message.type === 'move'
      && message.gameOver);
    black.send(JSON.stringify({ type: 'move', from: 'd8', to: 'h4' }));
    const [whiteEnded, blackEnded, whiteFinalMove, blackFinalMove] = await Promise.all([
      whiteMate, blackMate, whiteFinish, blackFinish,
    ]);
    assert.equal(whiteEnded.termination, 'checkmate');
    assert.equal(blackEnded.whiteScore, 0);
    assert.equal(whiteFinalMove.fen, blackFinalMove.fen);
    assert.equal(whiteFinalMove.gameOver, true);

    const rejected = await request(white, { type: 'move', from: 'e2', to: 'e4' });
    assert.equal(rejected.type, 'error');
    assert.match(rejected.message, /already ended/i);
    const rejoined = await sendAndWait(white, { type: 'leave-room' }, (message) => message.type === 'left-room');
    assert.equal(rejoined.type, 'left-room');
  } finally {
    white.close();
    black.close();
  }
});

test('threefold repetition ends the online game as a draw', async () => {
  const white = await connect(undefined, 'RepetitionTestWhite');
  const black = await connect(undefined, 'RepetitionTestBlack');
  try {
    const room = await request(white, { type: 'create-room', lobbyName: 'Repetition test' });
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    await Promise.all([
      whiteStart,
      request(black, { type: 'join-room', code: room.code }),
    ]);

    const line = [
      [white, 'g1', 'f3'],
      [black, 'g8', 'f6'],
      [white, 'f3', 'g1'],
      [black, 'f6', 'g8'],
      [white, 'g1', 'f3'],
      [black, 'g8', 'f6'],
      [white, 'f3', 'g1'],
      [black, 'f6', 'g8'],
    ];
    let whiteEnded;
    let blackEnded;
    for (const [index, [socket, from, to]] of line.entries()) {
      const peer = socket === white ? black : white;
      const ownMove = waitForMessage(socket, (message) => message.type === 'move');
      const peerMove = waitForMessage(peer, (message) => message.type === 'move');
      if (index === line.length - 1) {
        whiteEnded = waitForMessage(white, (message) => message.type === 'game-ended');
        blackEnded = waitForMessage(black, (message) => message.type === 'game-ended');
      }
      socket.send(JSON.stringify({ type: 'move', from, to }));
      await Promise.all([ownMove, peerMove]);
    }

    const [whiteResult, blackResult] = await Promise.all([whiteEnded, blackEnded]);
    assert.equal(whiteResult.termination, 'threefold');
    assert.equal(whiteResult.whiteScore, 0.5);
    assert.equal(blackResult.gameId, whiteResult.gameId);
    assert.equal(blackResult.termination, 'threefold');
  } finally {
    white.close();
    black.close();
  }
});

test('password recovery accepts email or username without revealing the linked email', async () => {
  const token = createAccount('RecoveryOwner');
  const endpointUrl = new URL(endpoint);
  endpointUrl.protocol = 'http:';
  endpointUrl.pathname = '/auth/recover';
  endpointUrl.search = '';
  endpointUrl.hash = '';
  const redirectTo = 'https://donaldtrumpeatsglue.github.io/OpenBoardChess/';
  const genericMessage = 'If an account exists for that email or username, password reset instructions have been sent.';

  const usernameResult = await postJson(endpointUrl, {
    identity: 'rEcOvErYoWnEr',
    redirectTo,
  });
  assert.equal(usernameResult.status, 200);
  assert.deepEqual(usernameResult.body, { message: genericMessage });
  assert.equal(passwordRecoveryRequests.at(-1).email, 'recoveryowner@example.test');
  assert.equal(passwordRecoveryRequests.at(-1).redirectTo, redirectTo);
  assert.equal(JSON.stringify(usernameResult.body).includes('@example.test'), false);

  const emailResult = await postJson(endpointUrl, {
    identity: 'recoveryowner@example.test',
    redirectTo,
  });
  assert.equal(emailResult.status, 200);
  assert.deepEqual(emailResult.body, { message: genericMessage });
  assert.equal(passwordRecoveryRequests.at(-1).email, 'recoveryowner@example.test');

  const unknownResult = await postJson(endpointUrl, {
    identity: 'UnknownRecovery',
    redirectTo,
  });
  assert.equal(unknownResult.status, 200);
  assert.deepEqual(unknownResult.body, { message: genericMessage });
});

test('password recovery codes verify by username without exposing the account email', async () => {
  const token = createAccount('RecoveryCodeOwner');
  const endpointUrl = new URL(endpoint);
  endpointUrl.protocol = 'http:';
  endpointUrl.pathname = '/auth/verify-recovery';
  endpointUrl.search = '';
  endpointUrl.hash = '';

  const result = await postJson(endpointUrl, {
    identity: 'recoverycodeowner',
    token: '123456',
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.access_token, token);
  assert.ok(result.body.refresh_token);
  assert.equal(result.body.user.email, undefined);
  assert.equal(JSON.stringify(result.body).includes('@example.test'), false);

  const invalidCode = await postJson(endpointUrl, {
    identity: 'recoverycodeowner',
    token: '000000',
  });
  assert.equal(invalidCode.status, 400);
  assert.deepEqual(invalidCode.body, { message: 'The recovery code is invalid or expired.' });
});

test('one account cannot create multiple active rooms from repeated or parallel requests', async () => {
  const token = createAccount('SingleRoomOwner');
  const host = await connectWithAccessToken(token, 'SingleRoomOwner');
  const secondConnection = await connectWithAccessToken(token, 'SingleRoomOwner');
  try {
    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Only Room',
    });
    assert.equal(created.type, 'room-created');

    const repeatedCreate = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Duplicate Room',
    });
    assert.equal(repeatedCreate.type, 'error');
    assert.match(repeatedCreate.message, new RegExp(created.code));

    const parallelCreate = await request(secondConnection, {
      type: 'create-room',
      lobbyName: 'Second Connection Room',
    });
    assert.equal(parallelCreate.type, 'error');
    assert.match(parallelCreate.message, new RegExp(created.code));

    const listing = await request(secondConnection, { type: 'list-public-rooms' });
    assert.equal(listing.rooms.filter((room) => room.code === created.code).length, 1);
  } finally {
    host.close();
    secondConnection.close();
  }
});

test('private and public lobbies share and enforce their custom chess rules', async () => {
  const variant = {
    boardSize: 8,
    noDraws: true,
    pieceMovements: {
      p: { w: ['n'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [],
  };
  const host = await connect(undefined, 'VariantPublicHost');
  const guest = await connect(undefined, 'VariantGuest');
  const privateHost = await connect(undefined, 'VariantPrivateHost');
  const invalidVariantHost = await connect(undefined, 'InvalidVariantHost');
  try {
    const publicLobby = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Custom public room',
      variant,
    });
    assert.equal(publicLobby.type, 'room-created');
    assert.deepEqual(publicLobby.variant, variant);

    const privateLobby = await request(privateHost, {
      type: 'create-room',
      lobbyName: 'Custom private room',
      variant,
    });
    assert.equal(privateLobby.type, 'room-created');
    assert.deepEqual(privateLobby.variant, variant);
    const disabledDrawOffer = await request(privateHost, { type: 'offer-draw' });
    assert.equal(disabledDrawOffer.type, 'error');
    assert.match(disabledDrawOffer.message, /draw offers are disabled/i);

    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = waitForMessage(guest, (message) => message.type === 'game-start');
    guest.send(JSON.stringify({ type: 'join-public-room', code: publicLobby.code }));
    const [hostGame, guestGame] = await Promise.all([hostStart, guestStart]);
    assert.deepEqual(guestGame.variant, variant);
    assert.equal(guestGame.moves.length, 0);
    assert.match(guestGame.fen, /NNNNNNNN/);

    const invalidMove = await request(host, { type: 'move', from: 'e2', to: 'e4' });
    assert.equal(invalidMove.type, 'error');
    assert.match(invalidMove.message, /illegal move/i);

    const opponentMove = waitForMessage(guest, (message) => message.type === 'move');
    const appliedMove = await request(host, { type: 'move', from: 'e2', to: 'f4' });
    const guestMove = await opponentMove;
    assert.equal(appliedMove.from, 'e2');
    assert.equal(appliedMove.to, 'f4');
    assert.equal(guestMove.fen, appliedMove.fen);
    assert.equal(guestMove.moves.length, 1);
    assert.equal(guestMove.variant.noDraws, true);

    const invalidBoard = await request(invalidVariantHost, {
      type: 'create-public-room',
      lobbyName: 'Unsupported board',
      variant: { ...variant, boardSize: 10 },
    });
    assert.equal(invalidBoard.type, 'error');
    assert.match(invalidBoard.message, /8×8/);
    assert.ok(hostGame.fen);
  } finally {
    host.close();
    guest.close();
    privateHost.close();
    invalidVariantHost.close();
  }
});

test('players can offer and agree to a draw when room rules allow it', async () => {
  const host = await connect(undefined, 'DrawOfferHost');
  const guest = await connect(undefined, 'DrawOfferGuest');
  try {
    const created = await request(host, { type: 'create-room', lobbyName: 'Draw offer room' });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = await request(guest, { type: 'join-room', code: created.code });
    assert.equal(guestStart.type, 'game-start');
    await hostStart;

    const hostFirstMove = waitForMessage(host, (message) => message.type === 'move');
    const guestFirstMove = waitForMessage(guest, (message) => message.type === 'move');
    host.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
    await Promise.all([hostFirstMove, guestFirstMove]);
    const hostSecondMove = waitForMessage(host, (message) => message.type === 'move');
    const guestSecondMove = waitForMessage(guest, (message) => message.type === 'move');
    guest.send(JSON.stringify({ type: 'move', from: 'e7', to: 'e5' }));
    await Promise.all([hostSecondMove, guestSecondMove]);

    const offerReceived = waitForMessage(guest, (message) => message.type === 'draw-offered');
    const offerSent = await sendAndWait(host, { type: 'offer-draw' }, (message) => message.type === 'draw-offer-sent');
    assert.equal(offerSent.type, 'draw-offer-sent');
    assert.equal((await offerReceived).name, 'DrawOfferHost');

    const declined = waitForMessage(host, (message) => message.type === 'draw-offer-declined');
    guest.send(JSON.stringify({ type: 'draw-response', accept: false }));
    await declined;

    const secondOfferReceived = waitForMessage(guest, (message) => message.type === 'draw-offered');
    const secondOfferSent = await sendAndWait(host, { type: 'offer-draw' }, (message) => message.type === 'draw-offer-sent');
    assert.equal(secondOfferSent.type, 'draw-offer-sent');
    await secondOfferReceived;

    const hostAgreed = waitForMessage(host, (message) => message.type === 'draw-agreed');
    const guestAgreed = waitForMessage(guest, (message) => message.type === 'draw-agreed');
    guest.send(JSON.stringify({ type: 'draw-response', accept: true }));
    await Promise.all([hostAgreed, guestAgreed]);
  } finally {
    host.close();
    guest.close();
  }
});

test('a player can explicitly leave a room and create another lobby', async () => {
  const host = await connect(undefined, 'LeavingHost');
  const guest = await connect(undefined, 'StayingGuest');
  try {
    const created = await request(host, {
      type: 'create-room',
      lobbyName: 'First lobby',
    });
    assert.equal(created.type, 'room-created');
    const gameStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = waitForMessage(guest, (message) => message.type === 'game-start');
    guest.send(JSON.stringify({ type: 'join-room', code: created.code }));
    await Promise.all([gameStart, guestStart]);

    const opponentLeft = waitForMessage(guest, (message) => message.type === 'opponent-left');
    const left = await sendAndWait(host, { type: 'leave-room' }, (message) => message.type === 'left-room');
    assert.deepEqual(left, { type: 'left-room' });
    await opponentLeft;

    const nextLobby = await request(host, {
      type: 'create-room',
      lobbyName: 'Second lobby',
    });
    assert.equal(nextLobby.type, 'room-created');
    assert.notEqual(nextLobby.code, created.code);
  } finally {
    host.close();
    guest.close();
  }
});

test('a public lobby is removed and cannot be rejoined after both players leave', async () => {
  const hostToken = createAccount('EmptyLobbyHost');
  const host = await connectWithAccessToken(hostToken, 'EmptyLobbyHost');
  const guest = await connect(undefined, 'EmptyLobbyGuest');
  const browser = await connect(undefined, 'EmptyLobbyBrowser');
  const reconnectingHost = await connectWithAccessToken(hostToken, 'EmptyLobbyHost');
  try {
    const room = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Empty when both leave',
    });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-public-room', code: room.code });
    await Promise.all([hostStart, guestStart]);

    const guestDeparture = waitForMessage(guest, (message) => message.type === 'opponent-left');
    await sendAndWait(host, { type: 'leave-room' }, (message) => message.type === 'left-room');
    await guestDeparture;
    await sendAndWait(guest, { type: 'leave-room' }, (message) => message.type === 'left-room');

    const listing = await request(browser, { type: 'list-public-rooms' });
    assert.equal(listing.rooms.some((listedRoom) => listedRoom.code === room.code), false);
    const rejoin = await request(reconnectingHost, {
      type: 'join-public-room',
      code: room.code,
    });
    assert.equal(rejoin.type, 'error');
    assert.match(rejoin.message, /not active/i);
  } finally {
    host.close();
    guest.close();
    browser.close();
    reconnectingHost.close();
  }
});

test('a disconnected guest sees a popup event and can reclaim their reserved seat', async () => {
  const hostToken = createAccount('RejoinHost');
  const guestToken = createAccount('RejoiningGuest');
  const host = await connectWithAccessToken(hostToken, 'RejoinHost');
  const guest = await connectWithAccessToken(guestToken, 'RejoiningGuest');
  const browser = await connect(undefined, 'RejoinBrowser');
  try {
    const room = await request(host, { type: 'create-public-room', lobbyName: 'Reconnect guest' });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-public-room', code: room.code });
    await Promise.all([hostStart, guestStart]);

    const guestMove = waitForMessage(guest, (message) => message.type === 'move');
    await sendAndWait(host, { type: 'move', from: 'e2', to: 'e4' }, (message) => message.type === 'move');
    await guestMove;
    const departure = waitForMessage(host, (message) => message.type === 'opponent-left');
    guest.close();
    await departure;

    const listing = await request(browser, { type: 'list-public-rooms' });
    assert.deepEqual(listing.rooms.filter((listedRoom) => listedRoom.code === room.code), [{
      code: room.code,
      name: 'Reconnect guest',
      host: 'RejoinHost',
      variantLabel: 'Standard chess',
      hostOnline: true,
      locked: false,
      inProgress: true,
      opponent: 'RejoiningGuest',
      opponentOnline: false,
      joinable: true,
      isYourGame: false,
      canJoin: true,
      canWatch: true,
      spectators: 0,
    }]);

    const rejoinedGuest = await connectWithAccessToken(guestToken, 'RejoiningGuest');
    try {
      const resumedHost = waitForMessage(host, (message) => message.type === 'game-start');
      const resumedGuest = await request(rejoinedGuest, { type: 'join-public-room', code: room.code });
      assert.equal((await resumedHost).color, 'w');
      assert.equal(resumedGuest.color, 'b');
      assert.equal(resumedGuest.players.b, 'RejoiningGuest');
      assert.equal(resumedGuest.fen, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    } finally {
      rejoinedGuest.close();
    }
  } finally {
    host.close();
    browser.close();
  }
});

test('a disconnected public host can rejoin with their original color', async () => {
  const hostToken = createAccount('ReturningHost', false, 'US');
  authUsers.get(hostToken).online_elo = 1600;
  authUsers.get(hostToken).online_games = 5;
  const host = await connectWithAccessToken(hostToken, 'ReturningHost');
  const guestToken = createAccount('WaitingGuest', false, 'GB');
  const guest = await connectWithAccessToken(guestToken, 'WaitingGuest');
  const browser = await connect(undefined, 'ReturningBrowser');
  try {
    const room = await request(host, { type: 'create-public-room', lobbyName: 'Reconnect host' });
    const guestStart = request(guest, { type: 'join-public-room', code: room.code });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const [guestGame, hostGame] = await Promise.all([guestStart, hostStart]);
    assert.equal(hostGame.playerProfiles.w.id, authUsers.get(hostToken).id);
    assert.equal(hostGame.playerProfiles.w.onlineElo, 1600);
    assert.equal(guestGame.playerProfiles.b.id, authUsers.get(guestToken).id);
    const departure = waitForMessage(guest, (message) => message.type === 'opponent-left');
    host.close();
    await departure;

    const listing = await request(browser, { type: 'list-public-rooms' });
    const listedRoom = listing.rooms.find((listed) => listed.code === room.code);
    assert.ok(listedRoom);
    assert.equal(listedRoom.hostOnline, false);
    assert.equal(listedRoom.joinable, true);

    const rejoinedHost = await connectWithAccessToken(hostToken, 'ReturningHost');
    try {
      const resumedGuest = waitForMessage(guest, (message) => message.type === 'game-start');
      const resumedHostGame = await request(rejoinedHost, { type: 'join-public-room', code: room.code });
      assert.equal(resumedHostGame.color, 'w');
      const resumedGuestGame = await resumedGuest;
      assert.equal(resumedGuestGame.color, 'b');
      assert.equal(resumedHostGame.playerProfiles.w.id, authUsers.get(hostToken).id);
      assert.equal(resumedHostGame.playerProfiles.w.onlineElo, 1600);
      assert.equal(resumedHostGame.playerProfiles.b.id, authUsers.get(guestToken).id);
    } finally {
      rejoinedHost.close();
    }
  } finally {
    guest.close();
    browser.close();
  }
});

test('a different player replacing a disconnected guest starts from the initial position', async () => {
  await assertReplacementStartsNewGame('disconnect');
});

test('a different player replacing a guest who left starts from the initial position', async () => {
  await assertReplacementStartsNewGame('leave');
});

test('a player cannot join or spectate their own public lobby, which remains visible to them', async () => {
  const hostToken = createAccount('OwnRoomHost');
  const host = await connectWithAccessToken(hostToken, 'OwnRoomHost');
  const secondHostConnection = await connectWithAccessToken(hostToken, 'OwnRoomHost');
  const guest = await connect(undefined, 'OwnRoomGuest');
  try {
    const room = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Visible own room',
    });
    const ownListing = await request(host, { type: 'list-public-rooms' });
    assert.deepEqual(ownListing.rooms.find((listedRoom) => listedRoom.code === room.code), {
      code: room.code,
      name: 'Visible own room',
      host: 'OwnRoomHost',
      variantLabel: 'Standard chess',
      hostOnline: true,
      locked: false,
      inProgress: false,
      joinable: true,
      isYourGame: true,
      canJoin: false,
      canWatch: false,
      spectators: 0,
    });

    const selfWatch = await request(host, { type: 'spectate-room', code: room.code });
    assert.equal(selfWatch.type, 'error');
    assert.match(selfWatch.message, /cannot spectate their own game/i);
    const selfJoin = await request(host, {
      type: 'join-public-room',
      code: room.code,
    });
    assert.equal(selfJoin.type, 'error');
    assert.match(selfJoin.message, /already connected/i);
    const secondConnectionWatch = await request(secondHostConnection, {
      type: 'spectate-room',
      code: room.code,
    });
    assert.equal(secondConnectionWatch.type, 'error');
    assert.match(secondConnectionWatch.message, /cannot spectate their own game/i);
    const secondConnectionJoin = await request(secondHostConnection, {
      type: 'join-public-room',
      code: room.code,
    });
    assert.equal(secondConnectionJoin.type, 'error');
    assert.match(secondConnectionJoin.message, /already connected/i);

    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = await request(guest, { type: 'join-public-room', code: room.code });
    assert.equal(guestStart.type, 'game-start');
    assert.equal((await hostStart).color, 'w');
  } finally {
    host.close();
    secondHostConnection.close();
    guest.close();
  }
});

test('optional lobby passwords block incorrect joins and allow the correct one', async () => {
  const host = await connect(undefined, 'LobbyOwner');
  const wrongGuest = await connect(undefined, 'WrongGuest');
  const guest = await connect(undefined, 'RightGuest');
  const watcher = await connect(undefined, 'LobbyWatcher');
  try {
    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Locked Game',
      password: 'secret-room',
    });
    assert.equal(created.locked, true);

    const listing = await request(wrongGuest, { type: 'list-public-rooms' });
    assert.equal(listing.rooms.find((room) => room.code === created.code).locked, true);

    const denied = await request(wrongGuest, {
      type: 'join-public-room',
      code: created.code,
      password: 'incorrect',
    });
    assert.match(denied.message, /password is incorrect/i);
    const deniedWatch = await request(watcher, {
      type: 'spectate-room',
      code: created.code,
      password: 'incorrect',
    });
    assert.match(deniedWatch.message, /password is incorrect/i);
    const hostCount = waitForMessage(host, (message) => message.type === 'spectator-count');
    const watcherCount = waitForMessage(watcher, (message) => message.type === 'spectator-count');
    const allowedWatch = await request(watcher, {
      type: 'spectate-room',
      code: created.code,
      password: 'secret-room',
    });
    assert.equal(allowedWatch.type, 'spectator-start');
    assert.equal(allowedWatch.waiting, true);
    assert.deepEqual(await hostCount, { type: 'spectator-count', count: 1 });
    assert.deepEqual(await watcherCount, { type: 'spectator-count', count: 1 });

    const hostStart = once(host, 'message').then(([data]) => JSON.parse(data.toString()));
    const guestStart = request(guest, {
      type: 'join-public-room',
      code: created.code,
      password: 'secret-room',
    });
    const [hostGame, guestGame] = await Promise.all([hostStart, guestStart]);
    assert.equal(hostGame.type, 'game-start');
    assert.equal(guestGame.type, 'game-start');
    assert.equal(guestGame.players.w, 'LobbyOwner');
    assert.equal(guestGame.players.b, 'RightGuest');
  } finally {
    for (const socket of [host, wrongGuest, guest, watcher]) socket.close();
  }
});

test('public room browser lists joinable games but not private invites or full games', async () => {
  const host = await connect(undefined, 'PublicHost');
  const privateHost = await connect(undefined, 'PrivateHost');
  const browser = await connect(undefined, 'RoomBrowser');
  const joiner = await connect(undefined, 'RoomJoiner');
  const starVariant = {
    boardSize: 8,
    noDraws: true,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'star-piece',
      name: 'Star',
      symbol: 'S',
      replaces: 'n',
      color: 'both',
      movements: ['q'],
    }],
  };

  try {
    const publicRoom = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Public Lobby',
      variant: starVariant,
    });

    const privateRoom = await request(privateHost, { type: 'create-room', lobbyName: 'Private Lobby' });
    assert.equal(publicRoom.type, 'room-created');
    assert.equal(publicRoom.isPublic, true);
    assert.equal(privateRoom.isPublic, false);

    const listing = await request(browser, { type: 'list-public-rooms' });
    assert.equal(listing.type, 'public-rooms');
    assert.deepEqual(listing.rooms.filter((listedRoom) => listedRoom.code === publicRoom.code), [{
      code: publicRoom.code,
      name: 'Public Lobby',
      host: 'PublicHost',
      variantLabel: 'Star variant · custom rules · no draws',
      hostOnline: true,
      locked: false,
      inProgress: false,
      joinable: true,
      isYourGame: false,
      canJoin: true,
      canWatch: true,
      spectators: 0,
    }]);

    const privateJoin = await request(joiner, {
      type: 'join-public-room',
      code: privateRoom.code,
    });
    assert.equal(privateJoin.type, 'error');
    assert.match(privateJoin.message, /not listed as a public game/i);

    const hostStart = once(host, 'message').then(([data]) => JSON.parse(data.toString()));
    const joinerStart = request(joiner, {
      type: 'join-public-room',
      code: publicRoom.code,
    });
    const [hostGame, joinerGame] = await Promise.all([hostStart, joinerStart]);
    assert.equal(hostGame.type, 'game-start');
    assert.equal(joinerGame.type, 'game-start');
    assert.equal(hostGame.color, 'w');
    assert.equal(joinerGame.color, 'b');
    assert.equal(joinerGame.players.w, 'PublicHost');
    assert.equal(joinerGame.players.b, 'RoomJoiner');

    const afterJoin = await request(browser, { type: 'list-public-rooms' });
    assert.deepEqual(afterJoin.rooms.filter((listedRoom) => listedRoom.code === publicRoom.code), [{
      code: publicRoom.code,
      name: 'Public Lobby',
      host: 'PublicHost',
      variantLabel: 'Star variant · custom rules · no draws',
      hostOnline: true,
      locked: false,
      inProgress: true,
      opponent: 'RoomJoiner',
      opponentOnline: true,
      joinable: false,
      isYourGame: false,
      canJoin: false,
      canWatch: true,
      spectators: 0,
    }]);
  } finally {
    for (const socket of [host, privateHost, browser, joiner]) socket.close();
  }
});

test('custom starting positions are validated and synchronized to both online players', async () => {
  const host = await connect(undefined, 'SetupHost');
  const guest = await connect(undefined, 'SetupGuest');
  const browser = await connect(undefined, 'SetupBrowser');
  const initialFen = '4k3/8/8/8/8/8/8/4K2R b - - 0 1';
  const updatedFen = '4k3/8/8/8/8/8/8/R3K3 b - - 0 1';
  try {
    const invalid = await request(host, {
      type: 'create-room',
      lobbyName: 'Invalid setup',
      initialFen: '8/8/8/8/8/8/8/8 w - - 0 1',
    });
    assert.equal(invalid.type, 'error');
    assert.match(invalid.message, /custom starting position is invalid/i);

    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Custom setup',
      initialFen,
    });
    assert.equal(created.type, 'room-created');
    assert.equal(created.initialFen, initialFen);

    const updated = await request(host, {
      type: 'update-room-position',
      initialFen: updatedFen,
    });
    assert.equal(updated.type, 'room-position-updated');
    assert.equal(updated.initialFen, updatedFen);
    assert.equal(updated.fen, updatedFen);

    const listing = await request(browser, { type: 'list-public-rooms' });
    assert.match(listing.rooms.find((room) => room.code === created.code).variantLabel, /custom starting position/i);

    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-public-room', code: created.code });
    const [hostGame, guestGame] = await Promise.all([hostStart, guestStart]);
    assert.equal(hostGame.initialFen, updatedFen);
    assert.equal(guestGame.initialFen, updatedFen);
    assert.equal(hostGame.fen, updatedFen);
    assert.equal(guestGame.fen, updatedFen);
    assert.equal(guestGame.color, 'b');

    const lockedPosition = await request(host, {
      type: 'update-room-position',
      initialFen,
    });
    assert.equal(lockedPosition.type, 'error');
    assert.match(lockedPosition.message, /only be changed before another player joins/i);

    const hostMove = waitForMessage(host, (message) => message.type === 'move');
    const guestMove = request(guest, { type: 'move', from: 'e8', to: 'd8' });
    const [hostUpdate, guestUpdate] = await Promise.all([hostMove, guestMove]);
    assert.equal(hostUpdate.fen, guestUpdate.fen);
    assert.match(hostUpdate.fen, /^3k4\//);
  } finally {
    host.close();
    guest.close();
    browser.close();
  }
});

test('multiple kings and placed custom pieces keep their identities and royal safety online', async () => {
  const host = await connect(undefined, 'MultiKingHost');
  const guest = await connect(undefined, 'MultiKingGuest');
  const customVariant = {
    boardSize: 8,
    noDraws: false,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'editor-knight-rook',
      name: 'Knight Rook',
      symbol: '♘',
      replaces: 'r',
      color: 'both',
      movements: ['n'],
    }],
  };
  const initialFen = 'k7/8/8/8/8/8/8/1R2K2K w - - 0 1';
  const initialPieceIds = { b1: 'editor-knight-rook' };
  try {
    const created = await request(host, {
      type: 'create-room',
      lobbyName: 'Multiple royal kings',
      variant: customVariant,
      initialFen,
      initialPieceIds,
    });
    assert.equal(created.type, 'room-created');
    assert.deepEqual(created.initialPieceIds, initialPieceIds);

    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-room', code: created.code });
    const [hostGame, guestGame] = await Promise.all([hostStart, guestStart]);
    assert.equal(hostGame.initialFen, initialFen);
    assert.deepEqual(hostGame.initialPieceIds, initialPieceIds);
    assert.equal(guestGame.initialFen, initialFen);
    assert.deepEqual(guestGame.initialPieceIds, initialPieceIds);

    const hostMove = waitForMessage(host, (message) => message.type === 'move');
    const customPieceMove = request(host, { type: 'move', from: 'b1', to: 'c3' });
    const [hostUpdate, guestUpdate] = await Promise.all([hostMove, customPieceMove]);
    assert.equal(hostUpdate.fen, guestUpdate.fen);
    assert.match(hostUpdate.fen, /^k7\/8\/8\/8\/8\/2N5\/8\/4K2K b/);
  } finally {
    host.close();
    guest.close();
  }
});

test('Serpent poison infects only the diagonal neighbours of its capture', async () => {
  const host = await connect(undefined, 'SerpentHost');
  const guest = await connect(undefined, 'SerpentGuest');
  const customVariant = {
    boardSize: 8,
    noDraws: false,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'serpent-piece',
      name: 'Serpent',
      symbol: 'S',
      replaces: 'b',
      color: 'both',
      movements: ['b'],
      studio: {
        movementType: 'slide',
        captureMode: 'both',
        range: 7,
        mirror: false,
        jump: false,
        promotion: false,
        vectors: [
          { dx: 1, dy: 1 }, { dx: 1, dy: -1 },
          { dx: -1, dy: 1 }, { dx: -1, dy: -1 },
        ],
        infection: true,
        infectionArea: 'diagonal',
      },
    }],
  };
  try {
    const room = await request(host, {
      type: 'create-room',
      lobbyName: 'Serpent poison test',
      variant: customVariant,
      initialFen: '7k/8/2ppp3/2ppp3/2ppB3/8/8/K7 w - - 0 1',
      initialPieceIds: { e4: 'serpent-piece' },
    });
    assert.equal(room.type, 'room-created');
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-room', code: room.code });
    await Promise.all([hostStart, guestStart]);

    const move = await request(host, { type: 'move', from: 'e4', to: 'd5' });
    assert.equal(move.type, 'move');
    assert.match(move.fen, /^7k\/8\/2PpP3\/2pBp3\/2Pp4\/8\/8\/K7 b/);
    assert.deepEqual([...move.infected].sort(), ['c4', 'c6', 'e6']);
  } finally {
    host.close();
    guest.close();
  }
});

test('custom Studio pieces do not trigger standard insufficient-material draws', async () => {
  const host = await connect(undefined, 'StudioDrawHost');
  const guest = await connect(undefined, 'StudioDrawGuest');
  const customVariant = {
    boardSize: 8,
    noDraws: false,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'star-piece',
      name: 'Star',
      symbol: 'S',
      replaces: 'n',
      color: 'w',
      movements: ['b'],
      directOnly: true,
      studio: {
        movementType: 'leap',
        captureMode: 'both',
        range: 1,
        mirror: false,
        jump: true,
        promotion: false,
        vectors: [{ dx: 1, dy: 2 }],
      },
    }],
  };
  const initialFen = '8/7k/8/8/3B4/8/8/K7 w - - 0 1';
  try {
    const room = await request(host, {
      type: 'create-room',
      lobbyName: 'Star material test',
      variant: customVariant,
      initialFen,
      initialPieceIds: { d4: 'star-piece' },
    });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-room', code: room.code });
    await Promise.all([hostStart, guestStart]);

    const replacedMovement = await request(host, { type: 'move', from: 'd4', to: 'e5' });
    assert.equal(replacedMovement.type, 'error');
    assert.match(replacedMovement.message, /illegal move/i);

    const guestMove = waitForMessage(guest, (message) => message.type === 'move');
    const move = await request(host, { type: 'move', from: 'd4', to: 'e6' });
    const mirroredMove = await guestMove;
    assert.equal(move.type, 'move');
    assert.equal(move.gameOver, false);
    assert.equal(mirroredMove.gameOver, false);
    assert.match(move.fen, /^8\/7k\/4B3\/8\/8\/8\/8\/K7 b/);
  } finally {
    host.close();
    guest.close();
  }
});

test('custom Studio attacks enforce check without inheriting the carrier piece attack', async () => {
  const host = await connect(undefined, 'StudioCheckHost');
  const guest = await connect(undefined, 'StudioCheckGuest');
  const customVariant = {
    boardSize: 8,
    noDraws: false,
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'check-star',
      name: 'Check Star',
      symbol: 'S',
      replaces: 'n',
      color: 'w',
      movements: ['n'],
      directOnly: true,
      studio: {
        movementType: 'leap',
        captureMode: 'both',
        range: 1,
        mirror: false,
        jump: true,
        promotion: false,
        vectors: [{ dx: 1, dy: 2 }],
      },
    }],
  };
  try {
    const room = await request(host, {
      type: 'create-room',
      lobbyName: 'Custom attack test',
      variant: customVariant,
      initialFen: '8/pp6/4k3/8/3B4/8/8/K7 b - - 0 1',
      initialPieceIds: { d4: 'check-star' },
    });
    assert.equal(room.type, 'room-created');
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-room', code: room.code });
    await Promise.all([hostStart, guestStart]);

    const illegal = await request(guest, { type: 'move', from: 'a7', to: 'a6' });
    assert.equal(illegal.type, 'error');
    assert.match(illegal.message, /illegal move/i);

    const safeMove = await request(guest, { type: 'move', from: 'e6', to: 'f6' });
    assert.equal(safeMove.type, 'move');
    assert.match(safeMove.fen, / w - - /);
  } finally {
    host.close();
    guest.close();
  }
});

test('standard insufficient material still ends online games as a draw', async () => {
  const host = await connect(undefined, 'InsufficientHost');
  const guest = await connect(undefined, 'InsufficientGuest');
  try {
    const room = await request(host, {
      type: 'create-room',
      lobbyName: 'Insufficient material test',
      initialFen: '8/7k/8/8/3B4/8/8/K7 w - - 0 1',
    });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-room', code: room.code });
    await Promise.all([hostStart, guestStart]);

    const hostEnded = waitForMessage(host, (message) => message.type === 'game-ended');
    const guestEnded = waitForMessage(guest, (message) => message.type === 'game-ended');
    const move = await request(host, { type: 'move', from: 'd4', to: 'e5' });
    const [hostResult, guestResult] = await Promise.all([hostEnded, guestEnded]);
    assert.equal(move.gameOver, true);
    assert.equal(hostResult.termination, 'insufficient');
    assert.equal(guestResult.termination, 'insufficient');
  } finally {
    host.close();
    guest.close();
  }
});

test('a move must protect every royal king online', async () => {
  const host = await connect(undefined, 'KingSafetyHost');
  const guest = await connect(undefined, 'KingSafetyGuest');
  const initialFen = 'k7/8/8/8/8/8/4r3/4K2K w - - 0 1';
  try {
    const created = await request(host, {
      type: 'create-room',
      lobbyName: 'Two king safety',
      initialFen,
    });
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-room', code: created.code });
    await Promise.all([hostStart, guestStart]);

    const illegal = await request(host, { type: 'move', from: 'h1', to: 'g1' });
    assert.equal(illegal.type, 'error');
    assert.match(illegal.message, /illegal move/i);

    const legalMove = await request(host, { type: 'move', from: 'e1', to: 'e2' });
    assert.equal(legalMove.type, 'move');
    assert.match(legalMove.fen, /^k7\/8\/8\/8\/8\/8\/4K3\/7K b/);
  } finally {
    host.close();
    guest.close();
  }
});

test('spectators can watch live public games without taking player slots', async () => {
  const host = await connect(undefined, 'SpectateHost');
  const spectator = await connect(undefined, 'GameWatcher');
  const joiner = await connect(undefined, 'SecondPlayer');
  const extraPlayer = await connect(undefined, 'ExtraPlayer');
  const browser = await connect(undefined, 'GameBrowser');

  try {
    const created = await request(host, { type: 'create-public-room', lobbyName: 'Live Match' });
    const hostCountUpdate = waitForMessage(host, (message) => message.type === 'spectator-count');
    const spectatorCountUpdate = waitForMessage(spectator, (message) => message.type === 'spectator-count');
    const initialWatch = await request(spectator, { type: 'spectate-room', code: created.code });
    assert.equal(initialWatch.type, 'spectator-start');
    assert.equal(initialWatch.waiting, true);
    assert.equal(initialWatch.spectators, 1);
    assert.deepEqual(initialWatch.players, { w: 'SpectateHost', b: 'Black' });
    assert.equal(initialWatch.fen, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    assert.deepEqual(await hostCountUpdate, { type: 'spectator-count', count: 1 });
    assert.deepEqual(await spectatorCountUpdate, { type: 'spectator-count', count: 1 });
    const waitingListing = await request(browser, { type: 'list-public-rooms' });
    assert.equal(waitingListing.rooms.find((room) => room.code === created.code).spectators, 1);
    assert.equal((await request(spectator, { type: 'move', from: 'e2', to: 'e4' })).type, 'error');

    const spectatorStart = once(spectator, 'message').then(([data]) => JSON.parse(data.toString()));
    const hostStart = once(host, 'message').then(([data]) => JSON.parse(data.toString()));
    const joinerStart = request(joiner, { type: 'join-public-room', code: created.code });
    const [watchUpdate, hostGame, joinerGame] = await Promise.all([spectatorStart, hostStart, joinerStart]);
    assert.equal(watchUpdate.type, 'spectator-start');
    assert.equal(watchUpdate.waiting, false);
    assert.deepEqual(watchUpdate.players, { w: 'SpectateHost', b: 'SecondPlayer' });
    assert.equal(hostGame.color, 'w');
    assert.equal(joinerGame.color, 'b');

    const liveUpdate = once(spectator, 'message').then(([data]) => JSON.parse(data.toString()));
    const playerUpdate = once(joiner, 'message').then(([data]) => JSON.parse(data.toString()));
    host.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
    const [spectatorMove, joinerMove] = await Promise.all([liveUpdate, playerUpdate]);
    assert.equal(spectatorMove.type, 'move');
    assert.equal(spectatorMove.san, 'e4');
    assert.equal(joinerMove.fen, spectatorMove.fen);

    const listing = await request(browser, { type: 'list-public-rooms' });
    assert.deepEqual(listing.rooms.filter((listedRoom) => listedRoom.code === created.code), [{
      code: created.code,
      name: 'Live Match',
      host: 'SpectateHost',
      variantLabel: 'Standard chess',
      hostOnline: true,
      locked: false,
      inProgress: true,
      opponent: 'SecondPlayer',
      opponentOnline: true,
      joinable: false,
      isYourGame: false,
      canJoin: false,
      canWatch: true,
      spectators: 1,
    }]);
    const fullRoom = await request(extraPlayer, { type: 'join-public-room', code: created.code });
    assert.equal(fullRoom.type, 'error');
    assert.match(fullRoom.message, /already has two players/i);

    const leavingCount = once(host, 'message').then(([data]) => JSON.parse(data.toString()));
    spectator.close();
    assert.deepEqual(await leavingCount, { type: 'spectator-count', count: 0 });
    const updatedListing = await request(browser, { type: 'list-public-rooms' });
    assert.equal(updatedListing.rooms.find((room) => room.code === created.code).spectators, 0);
  } finally {
    for (const socket of [host, spectator, joiner, extraPlayer, browser]) socket.close();
  }
});

test('players and spectators see both chat channels and preserve separate histories', async () => {
  const host = await connect(undefined, 'ChatHost');
  const guest = await connect(undefined, 'ChatGuest');
  const spectator = await connect(undefined, 'ChatSpectator');
  const otherSpectator = await connect(undefined, 'OtherSpectator');
  const lateSpectator = await connect(undefined, 'LateSpectator');
  const hostMessages = [];
  const guestMessages = [];
  const capture = (messages) => (data) => messages.push(JSON.parse(data.toString()));

  try {
    const created = await request(host, { type: 'create-room', lobbyName: 'Chat Room' });
    const earlyPlayerChat = await sendAndWait(host, {
      type: 'chat-send',
      text: 'Before the second player joins',
    }, (message) => message.type === 'chat-message');
    assert.equal(earlyPlayerChat.channel, 'players');
    assert.equal(earlyPlayerChat.name, 'ChatHost');

    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = await request(guest, { type: 'join-room', code: created.code });
    const playerStart = await hostStart;
    assert.equal(guestStart.playerChat.length, 1);
    assert.equal(guestStart.playerChat[0].text, 'Before the second player joins');
    assert.deepEqual(guestStart.spectatorChat, []);
    assert.equal(playerStart.playerChat.length, 1);
    assert.deepEqual(playerStart.spectatorChat, []);

    const spectatorStart = await request(spectator, { type: 'spectate-room', code: created.code });
    assert.equal(spectatorStart.playerChat.length, 1);
    assert.equal(spectatorStart.spectatorChat.length, 0);
    await waitForMessage(spectator, (message) => message.type === 'spectator-count');

    const otherStart = await request(otherSpectator, { type: 'spectate-room', code: created.code });
    assert.equal(otherStart.spectatorChat.length, 0);
    assert.equal(otherStart.playerChat.length, 1);
    await waitForMessage(otherSpectator, (message) => message.type === 'spectator-count');

    host.on('message', capture(hostMessages));
    guest.on('message', capture(guestMessages));
    const hostSpectatorMessage = waitForMessage(host, (message) => (
      message.type === 'chat-message' && message.text === 'Only spectators should see this'
    ));
    const guestSpectatorMessage = waitForMessage(guest, (message) => (
      message.type === 'chat-message' && message.text === 'Only spectators should see this'
    ));
    const spectatorReply = waitForMessage(otherSpectator, (message) => message.type === 'chat-message');
    const spectatorMessage = await sendAndWait(spectator, {
      type: 'chat-send',
      text: 'Only spectators should see this',
    }, (message) => message.type === 'chat-message');
    const spectatorPeerMessage = await spectatorReply;
    assert.equal(spectatorMessage.channel, 'spectators');
    assert.equal(spectatorPeerMessage.text, 'Only spectators should see this');
    assert.equal((await hostSpectatorMessage).channel, 'spectators');
    assert.equal((await guestSpectatorMessage).channel, 'spectators');

    const guestPlayerReply = waitForMessage(guest, (message) => (
      message.type === 'chat-message' && message.text === 'Only players should see this'
    ));
    const spectatorPlayerMessage = waitForMessage(spectator, (message) => (
      message.type === 'chat-message' && message.text === 'Only players should see this'
    ));
    const otherSpectatorPlayerMessage = waitForMessage(otherSpectator, (message) => (
      message.type === 'chat-message' && message.text === 'Only players should see this'
    ));
    const hostPlayerMessage = await sendAndWait(host, {
      type: 'chat-send',
      text: 'Only players should see this',
    }, (message) => message.type === 'chat-message' && message.text === 'Only players should see this');
    const guestPlayerMessage = await guestPlayerReply;
    assert.equal(hostPlayerMessage.channel, 'players');
    assert.equal(guestPlayerMessage.channel, 'players');
    assert.equal((await spectatorPlayerMessage).channel, 'players');
    assert.equal((await otherSpectatorPlayerMessage).channel, 'players');
    assert.equal(hostMessages.some((message) => message.channel === 'spectators'), true);
    assert.equal(guestMessages.some((message) => message.channel === 'spectators'), true);

    const lateStart = await request(lateSpectator, { type: 'spectate-room', code: created.code });
    assert.equal(lateStart.spectatorChat.length, 1);
    assert.equal(lateStart.spectatorChat[0].text, 'Only spectators should see this');
    assert.equal(lateStart.playerChat.length, 2);
  } finally {
    for (const socket of [host, guest, spectator, otherSpectator, lateSpectator]) socket.close();
  }
});

test('room chat rejects empty and oversized messages and limits message bursts', async () => {
  const host = await connect(undefined, 'RateLimitedPlayer');
  try {
    await request(host, { type: 'create-room', lobbyName: 'Chat Limits' });
    const empty = await request(host, { type: 'chat-send', text: '   ' });
    assert.equal(empty.type, 'error');
    assert.match(empty.message, /1–300 characters/i);

    const oversized = await request(host, { type: 'chat-send', text: 'x'.repeat(301) });
    assert.equal(oversized.type, 'error');
    assert.match(oversized.message, /1–300 characters/i);

    for (let messageNumber = 1; messageNumber <= 5; messageNumber += 1) {
      const message = await request(host, { type: 'chat-send', text: `Message ${messageNumber}` });
      assert.equal(message.type, 'chat-message');
    }
    const rateLimited = await request(host, { type: 'chat-send', text: 'One too many' });
    assert.equal(rateLimited.type, 'error');
    assert.match(rateLimited.message, /too quickly/i);
  } finally {
    host.close();
  }
});

test('social API protects friend requests and direct messages behind account authentication', async () => {
  const senderToken = createAccount('SocialSender', true, 'US');
  const recipientToken = createAccount('SocialRecipient', true, 'CA');
  const unrelatedToken = createAccount('SocialStranger', true, 'GB');
  const declinerToken = createAccount('SocialDecliner', true, 'AU');
  const senderHeaders = { Authorization: makeAuthorizationHeader(senderToken) };
  const recipientHeaders = { Authorization: makeAuthorizationHeader(recipientToken) };
  const declinerHeaders = { Authorization: makeAuthorizationHeader(declinerToken) };

  const signedOut = await getJson(socialUrl('/social/overview'));
  assert.equal(signedOut.status, 401);
  const signedOutHide = await postJson(socialUrl('/social/notifications/hide'), { notificationIds: ['11111111-1111-4111-8111-111111111111'] });
  assert.equal(signedOutHide.status, 401);
  const invalidHide = await postJson(socialUrl('/social/notifications/hide'), { notificationIds: ['bad'] }, undefined, recipientHeaders);
  assert.equal(invalidHide.status, 400);
  const validHide = await postJson(socialUrl('/social/notifications/hide'), { notificationIds: ['11111111-1111-4111-8111-111111111111'] }, undefined, recipientHeaders);
  assert.equal(validHide.status, 200);
  assert.deepEqual(validHide.body, { hidden: 1 });
  const signedOutSync = await getJson(socialUrl('/social/notifications/sync'));
  assert.equal(signedOutSync.status, 401);
  const validSync = await getJson(socialUrl('/social/notifications/sync'), recipientToken);
  assert.equal(validSync.status, 200);
  assert.ok(validSync.body.overview && Array.isArray(validSync.body.notifications));
  assert.ok(!Number.isNaN(new Date(validSync.body.serverNow).getTime()));

  const emptyOverview = await getJson(socialUrl('/social/overview'), senderToken);
  assert.equal(emptyOverview.status, 200);
  assert.deepEqual(emptyOverview.body, {
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    challengeNotifications: [],
    blockedUsers: [],
    blockedBy: [],
  });

  const invalidRequest = await postJson(
    socialUrl('/social/friends/request'),
    { username: 'x' },
    undefined,
    senderHeaders,
  );
  assert.equal(invalidRequest.status, 400);

  const sentRequest = await postJson(
    socialUrl('/social/friends/request'),
    { username: 'SocialRecipient' },
    undefined,
    senderHeaders,
  );
  assert.equal(sentRequest.status, 200, JSON.stringify(sentRequest.body));
  assert.equal(sentRequest.body.status, 'pending');
  assert.match(sentRequest.body.id, /^[0-9a-f-]{36}$/i);
  const senderPending = await getJson(socialUrl('/social/overview'), senderToken);
  assert.equal(senderPending.body.outgoingRequests[0].username, 'SocialRecipient');

  const recipientOverview = await getJson(socialUrl('/social/overview'), recipientToken);
  assert.equal(recipientOverview.body.incomingRequests.length, 1);
  assert.equal(recipientOverview.body.incomingRequests[0].username, 'SocialSender');
  assert.equal(recipientOverview.body.incomingRequests[0].countryCode, 'US');
  assert.equal(recipientOverview.body.friends.length, 0);

  const invalidResponse = await postJson(
    socialUrl('/social/friends/respond'),
    { requestId: 'not-a-uuid', accept: true },
    undefined,
    recipientHeaders,
  );
  assert.equal(invalidResponse.status, 400);

  const acceptedRequest = await postJson(
    socialUrl('/social/friends/respond'),
    { requestId: sentRequest.body.id, accept: true },
    undefined,
    recipientHeaders,
  );
  assert.equal(acceptedRequest.status, 200);
  assert.deepEqual(acceptedRequest.body, { accepted: true });

  const senderFriends = await getJson(socialUrl('/social/overview'), senderToken);
  assert.equal(senderFriends.body.friends.length, 1);
  assert.equal(senderFriends.body.friends[0].username, 'SocialRecipient');
  assert.equal(senderFriends.body.friends[0].countryCode, 'CA');

  const duplicateFriendRequest = await postJson(
    socialUrl('/social/friends/request'),
    { username: 'SocialRecipient' },
    undefined,
    senderHeaders,
  );
  assert.equal(duplicateFriendRequest.status, 200);
  assert.equal(duplicateFriendRequest.body.status, 'already_friends');
  assert.equal((await getJson(socialUrl('/social/overview'), recipientToken)).body.incomingRequests.length, 0);

  const invalidPlayNowChallenge = await postJson(
    socialUrl('/social/challenges'),
    { username: 'SocialRecipient', challengeType: 'now', roomCode: 'bad' },
    undefined,
    senderHeaders,
  );
  assert.equal(invalidPlayNowChallenge.status, 400);

  const playNowChallenge = await postJson(
    socialUrl('/social/challenges'),
    { username: 'SocialRecipient', challengeType: 'now', roomCode: 'A1B2C3' },
    undefined,
    senderHeaders,
  );
  assert.equal(playNowChallenge.status, 200, JSON.stringify(playNowChallenge.body));
  assert.equal(playNowChallenge.body.status, 'sent');
  const duplicateChallenge = await postJson(
    socialUrl('/social/challenges'),
    { username: 'SocialRecipient', challengeType: 'now', roomCode: 'D4E5F6' },
    undefined,
    senderHeaders,
  );
  assert.equal(duplicateChallenge.body.status, 'already_pending');
  const recipientChallengeInbox = await getJson(socialUrl('/social/overview'), recipientToken);
  assert.equal(recipientChallengeInbox.body.challengeNotifications.length, 1);
  assert.equal(recipientChallengeInbox.body.challengeNotifications[0].senderUsername, 'SocialSender');
  assert.equal(recipientChallengeInbox.body.challengeNotifications[0].challengeType, 'now');
  assert.equal(recipientChallengeInbox.body.challengeNotifications[0].roomCode, 'A1B2C3');
  const acceptedPlayNowChallenge = await postJson(
    socialUrl('/social/challenges/respond'),
    { challengeId: playNowChallenge.body.id, accept: true },
    undefined,
    recipientHeaders,
  );
  assert.deepEqual(acceptedPlayNowChallenge.body, { status: 'accepted' });
  const senderChallengeInboxAfterAccept = await getJson(socialUrl('/social/overview'), senderToken);
  assert.equal(senderChallengeInboxAfterAccept.body.challengeNotifications.find((entry) => (
    entry.id === playNowChallenge.body.id
  )).status, 'accepted');

  const pastScheduledChallenge = await postJson(
    socialUrl('/social/challenges'),
    { username: 'SocialDecliner', challengeType: 'scheduled', scheduledAt: new Date(Date.now() - 60_000).toISOString() },
    undefined,
    senderHeaders,
  );
  assert.equal(pastScheduledChallenge.status, 400);

  const scheduleTime = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const scheduledChallenge = await postJson(
    socialUrl('/social/challenges'),
    { username: 'SocialDecliner', challengeType: 'scheduled', scheduledAt: scheduleTime },
    undefined,
    senderHeaders,
  );
  assert.equal(scheduledChallenge.status, 200, JSON.stringify(scheduledChallenge.body));
  assert.equal(scheduledChallenge.body.status, 'sent');
  const declinedChallenge = await postJson(
    socialUrl('/social/challenges/respond'),
    { challengeId: scheduledChallenge.body.id, accept: false },
    undefined,
    declinerHeaders,
  );
  assert.deepEqual(declinedChallenge.body, { status: 'declined' });
  const senderChallengeInbox = await getJson(socialUrl('/social/overview'), senderToken);
  assert.equal(senderChallengeInbox.body.challengeNotifications.find((entry) => (
    entry.id === scheduledChallenge.body.id
  )).status, 'declined');

  const deniedMessage = await postJson(
    socialUrl('/social/messages'),
    { username: 'SocialStranger', text: 'Not a friend yet' },
    undefined,
    senderHeaders,
  );
  assert.equal(deniedMessage.status, 400);
  assert.match(deniedMessage.body.message, /after you are friends/i);

  const sentMessage = await postJson(
    socialUrl('/social/messages'),
    { username: 'SocialRecipient', text: 'Hello from Openboard' },
    undefined,
    senderHeaders,
  );
  assert.equal(sentMessage.status, 200);
  assert.equal(sentMessage.body.body, 'Hello from Openboard');
  assert.equal(sentMessage.body.senderId, authUsers.get(senderToken).id);

  const unreadOverview = await getJson(socialUrl('/social/overview'), recipientToken);
  assert.equal(unreadOverview.body.friends[0].unreadCount, 1);

  const readConversation = await getJson(
    socialUrl(`/social/messages/${authUsers.get(senderToken).id}`),
    recipientToken,
  );
  assert.equal(readConversation.status, 200);
  assert.equal(readConversation.body.length, 1);
  assert.equal(readConversation.body[0].body, 'Hello from Openboard');
  assert.ok(readConversation.body[0].readAt);

  const readOverview = await getJson(socialUrl('/social/overview'), recipientToken);
  assert.equal(readOverview.body.friends[0].unreadCount, 0);

  const blocked = await postJson(
    socialUrl('/social/blocks'),
    { username: 'SocialRecipient', block: true },
    undefined,
    senderHeaders,
  );
  assert.equal(blocked.status, 200);
  assert.deepEqual(blocked.body, { blocked: true });
  const afterBlock = await getJson(socialUrl('/social/overview'), senderToken);
  assert.equal(afterBlock.body.friends.length, 0);
  assert.equal(afterBlock.body.blockedUsers[0].username, 'SocialRecipient');
  const blockedMessage = await postJson(
    socialUrl('/social/messages'),
    { username: 'SocialRecipient', text: 'This should not send' },
    undefined,
    senderHeaders,
  );
  assert.equal(blockedMessage.status, 400);
  const unblocked = await postJson(
    socialUrl('/social/blocks'),
    { username: 'SocialRecipient', block: false },
    undefined,
    senderHeaders,
  );
  assert.equal(unblocked.status, 200);

  const declineRequest = await postJson(
    socialUrl('/social/friends/request'),
    { username: 'SocialDecliner' },
    undefined,
    senderHeaders,
  );
  assert.equal(declineRequest.status, 200);
  const declinedResponse = await postJson(
    socialUrl('/social/friends/respond'),
    { requestId: declineRequest.body.id, accept: false },
    undefined,
    declinerHeaders,
  );
  assert.equal(declinedResponse.status, 200);
  assert.deepEqual(declinedResponse.body, { accepted: false });
  const declinedOverview = await getJson(socialUrl('/social/overview'), declinerToken);
  assert.equal(declinedOverview.body.incomingRequests.length, 0);
  assert.equal(declinedOverview.body.friends.length, 0);

  const unauthorizedMessage = await getJson(
    socialUrl(`/social/messages/${authUsers.get(recipientToken).id}`),
    unrelatedToken,
  );
  assert.equal(unauthorizedMessage.status, 400);
  assert.match(unauthorizedMessage.body.message, /after you are friends/i);
});

test('notifications and challenges work with the older social database schema', async () => {
  const senderToken = createAccount('LegacySender', true, 'US');
  const recipientToken = createAccount('LegacyRecipient', true, 'CA');
  const senderHeaders = { Authorization: makeAuthorizationHeader(senderToken) };
  const recipientHeaders = { Authorization: makeAuthorizationHeader(recipientToken) };
  legacySocialSchema = true;
  try {
    const created = await postJson(
      socialUrl('/social/challenges'),
      {
        username: 'LegacyRecipient',
        challengeType: 'now',
        roomCode: 'L3G4C5',
        metadata: { boardSize: 8, pieceCount: 32, chessType: 'normal-chess' },
      },
      undefined,
      senderHeaders,
    );
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.equal(created.body.status, 'sent');

    const sync = await getJson(socialUrl('/social/notifications/sync'), recipientToken);
    assert.equal(sync.status, 200, JSON.stringify(sync.body));
    assert.equal(sync.body.legacyNotifications, true);
    assert.ok(Array.isArray(sync.body.overview.challengeNotifications));
    assert.ok(sync.body.overview.challengeNotifications[0].expiresAt);
    const notification = sync.body.notifications.find((entry) => entry.challengeId === created.body.id);
    assert.ok(notification, 'expected a derived challenge notification');
    assert.equal(notification.type, 'challenge_received');
    assert.equal(notification.fallbackKey, `legacy:challenge:${created.body.id}:received`);
    assert.match(notification.message, /challenged you to play now/i);

    const list = await getJson(socialUrl('/social/notifications'), recipientToken);
    assert.equal(list.status, 200);
    assert.equal(list.body.length, 1);

    const read = await postJson(
      socialUrl('/social/notifications/read'),
      { notificationIds: ['11111111-1111-4111-8111-111111111111'] },
      undefined,
      recipientHeaders,
    );
    assert.equal(read.status, 200);
    assert.deepEqual(read.body, { marked: 0 });
    const hide = await postJson(
      socialUrl('/social/notifications/hide'),
      { notificationIds: ['11111111-1111-4111-8111-111111111111'] },
      undefined,
      recipientHeaders,
    );
    assert.equal(hide.status, 200);
    assert.deepEqual(hide.body, { hidden: 0 });

    const games = await getJson(socialUrl('/social/games'), recipientToken);
    assert.equal(games.status, 200);
    assert.deepEqual(games.body, []);

    const cancelled = await postJson(
      socialUrl('/social/challenges/cancel'),
      { challengeId: created.body.id },
      undefined,
      senderHeaders,
    );
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.equal(cancelled.body.status, 'cancelled');
    const afterCancel = await getJson(socialUrl('/social/notifications/sync'), recipientToken);
    assert.equal(afterCancel.status, 200);
    assert.equal(afterCancel.body.notifications.some((entry) => entry.challengeId === created.body.id), false);
  } finally {
    legacySocialSchema = false;
  }
});

test('player search and account identity remain usable before optional profile migrations', async () => {
  const token = createAccount('LegacyProfileUser', true, 'US');
  const account = authUsers.get(token);
  let socket;
  profileSchemaMissingOptionalColumns = true;
  try {
    const publicProfile = await getJson(socialUrl('/profiles/LegacyProfileUser'));
    assert.equal(publicProfile.status, 200);
    assert.deepEqual(publicProfile.body, {
      username: 'LegacyProfileUser',
      countryCode: null,
      onlineElo: 1200,
      onlineGames: 0,
      onlineWins: 0,
      onlineDraws: 0,
      onlineLosses: 0,
      onlineChaosElo: 1200,
      onlineChaosGames: 0,
      onlineChaosWins: 0,
      onlineChaosDraws: 0,
      onlineChaosLosses: 0,
    });
    const viewedOwnProfile = await getJson(socialUrl('/profiles/LegacyProfileUser'), token);
    assert.equal(viewedOwnProfile.status, 200);
    assert.equal(viewedOwnProfile.body.isOwnProfile, true);

    const membersUrl = socialUrl('/community/members');
    membersUrl.searchParams.set('search', 'Legacy');
    const members = await getJson(membersUrl);
    assert.equal(members.status, 200);
    assert.equal(members.body.ratingsAvailable, false);
    assert.equal(members.body.members[0].username, 'LegacyProfileUser');
    assert.equal(members.body.members[0].onlineElo, null);
    membersUrl.searchParams.set('country', 'US');
    const unsupportedFilter = await getJson(membersUrl);
    assert.equal(unsupportedFilter.status, 200);
    assert.match(unsupportedFilter.body.message, /profile database is updated/i);

    const ownProfile = await getJson(socialUrl('/profile/me'), token);
    assert.equal(ownProfile.status, 200);
    assert.equal(ownProfile.body.isOwnProfile, true);
    assert.equal(ownProfile.body.username, 'LegacyProfileUser');
    assert.equal(ownProfile.body.onlineElo, 1200);

    socket = new WebSocket(endpoint);
    await once(socket, 'open');
    assert.deepEqual(await request(socket, { type: 'authenticate', accessToken: token }), {
      type: 'authenticated',
      username: 'LegacyProfileUser',
    });

    socialSchemaMissing = true;
    const socialOverview = await getJson(socialUrl('/social/overview'), token);
    assert.equal(socialOverview.status, 503);
    assert.match(socialOverview.body.message, /run supabase\/schema\.sql/i);
  } finally {
    profileSchemaMissingOptionalColumns = false;
    socialSchemaMissing = false;
    socket?.close();
  }
});

test('public Chaos Chess rooms run on the 18×18 board with custom units and double-step pawns', async () => {
  const host = await connect(undefined, 'ChaosHost');
  const guest = await connect(undefined, 'ChaosGuest');
  const browser = await connect(undefined, 'ChaosBrowser');
  const chaosFen = '5r3k2r5/18/18/18/18/9p8/18/18/18/18/18/18/9P8/18/18/18/18/5R3K2R5 w KQkq - 0 1';
  const slideStudio = {
    vectors: [
      { dx: 1, dy: 0, mode: 'both' },
      { dx: -1, dy: 0, mode: 'both' },
      { dx: 0, dy: 1, mode: 'both' },
      { dx: 0, dy: -1, mode: 'both' },
    ],
    movementType: 'slide',
    captureMode: 'both',
    range: 3,
    mirror: false,
    jump: false,
    promotion: false,
    projectile: false,
    infection: false,
    infectionArea: 'square',
    crush: false,
  };
  const chaosVariant = {
    boardSize: 18,
    noDraws: false,
    projectiles: { enabled: true },
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: Array.from({ length: 12 }, (_, index) => ({
      id: `chaos-unit${index}`,
      name: `Chaos Unit ${index}`,
      symbol: 'R',
      replaces: 'r',
      color: 'both',
      movements: ['r'],
      studio: slideStudio,
      ...(index === 0 ? { image: `data:image/png;base64,${'A'.repeat(40000)}` } : {}),
    })),
  };
  try {
    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Chaos public room',
      variant: chaosVariant,
      initialFen: chaosFen,
      initialPieceIds: { f1: 'chaos-unit0', m18: 'chaos-unit0' },
    });
    assert.equal(created.type, 'room-created');
    assert.equal(created.variant.boardSize, 18);
    assert.equal(created.initialFen, chaosFen);

    const listing = await request(browser, { type: 'list-public-rooms' });
    assert.match(listing.rooms.find((room) => room.code === created.code).variantLabel, /Chess Wars/);

    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-public-room', code: created.code });
    const [hostGame, guestGame] = await Promise.all([hostStart, guestStart]);
    assert.equal(hostGame.variant.boardSize, 18);
    assert.equal(guestGame.fen, chaosFen);

    const guestSeesSlide = waitForMessage(guest, (message) => message.type === 'move');
    const hostSlide = await request(host, { type: 'move', from: 'f1', to: 'f4' });
    assert.equal(hostSlide.type, 'move');
    assert.equal(hostSlide.to, 'f4');
    assert.equal((await guestSeesSlide).from, 'f1');

    const hostSeesPawn = waitForMessage(host, (message) => message.type === 'move');
    const guestPawn = await request(guest, { type: 'move', from: 'j13', to: 'j11' });
    assert.equal(guestPawn.type, 'move');
    assert.equal(guestPawn.to, 'j11');
    assert.equal((await hostSeesPawn).from, 'j13');

    const wrongBoardMove = await request(host, { type: 'move', from: 'e2', to: 'e4' });
    assert.equal(wrongBoardMove.type, 'error');
  } finally {
    host.close();
    guest.close();
    browser.close();
  }
});

test('Chaos Chess pawns can promote to a custom Chaos unit online', async () => {
  const host = await connect(undefined, 'ChaosPromoHost');
  const guest = await connect(undefined, 'ChaosPromoGuest');
  const promotionFen = '1k16/9P8/18/18/18/18/18/18/18/18/18/18/18/18/18/18/18/K17 w - - 0 1';
  const chaosVariant = {
    boardSize: 18,
    noDraws: false,
    projectiles: { enabled: true },
    pieceMovements: {
      p: { w: ['p'], b: ['p'] },
      n: { w: ['n'], b: ['n'] },
      b: { w: ['b'], b: ['b'] },
      r: { w: ['r'], b: ['r'] },
      q: { w: ['q'], b: ['q'] },
    },
    customPieces: [{
      id: 'chaos-dragon',
      name: 'Dragon',
      symbol: 'D',
      replaces: 'n',
      color: 'both',
      movements: ['n'],
      studio: {
        vectors: [
          { dx: 1, dy: 2, mode: 'both' },
          { dx: 2, dy: 1, mode: 'both' },
          { dx: -1, dy: 2, mode: 'both' },
          { dx: -2, dy: 1, mode: 'both' },
          { dx: 1, dy: -2, mode: 'both' },
          { dx: 2, dy: -1, mode: 'both' },
          { dx: -1, dy: -2, mode: 'both' },
          { dx: -2, dy: -1, mode: 'both' },
        ],
        movementType: 'leap',
        captureMode: 'both',
        range: 1,
        mirror: false,
        jump: true,
        promotion: false,
        projectile: false,
        infection: false,
        infectionArea: 'square',
        crush: false,
      },
    }],
  };
  try {
    const created = await request(host, {
      type: 'create-public-room',
      lobbyName: 'Chaos promotion',
      variant: chaosVariant,
      initialFen: promotionFen,
    });
    assert.equal(created.type, 'room-created', created.message);
    const hostStart = waitForMessage(host, (message) => message.type === 'game-start');
    const guestStart = request(guest, { type: 'join-public-room', code: created.code });
    await Promise.all([hostStart, guestStart]);

    const guestMove = waitForMessage(guest, (message) => message.type === 'move');
    const promotionMove = await request(host, {
      type: 'move',
      from: 'j17',
      to: 'j18',
      promotion: 'q',
      customPromotionId: 'chaos-dragon',
    });
    assert.equal(promotionMove.type, 'move');
    assert.equal(promotionMove.promotion, 'n');
    assert.equal(promotionMove.customPromotionId, 'chaos-dragon');
    assert.match(promotionMove.fen, /^1k7N8\//);
    assert.equal(promotionMove.moves[0].customPromotionId, 'chaos-dragon');
    assert.equal((await guestMove).customPromotionId, 'chaos-dragon');
  } finally {
    host.close();
    guest.close();
  }
});

test('online game state is persisted after every validated move with version checks and participant-only reads', async () => {
  const whiteToken = createAccount('PersistWhite');
  const blackToken = createAccount('PersistBlack');
  const strangerToken = createAccount('PersistStranger');
  const white = await connectWithAccessToken(whiteToken, 'PersistWhite');
  const black = await connectWithAccessToken(blackToken, 'PersistBlack');
  try {
    const room = await request(white, {
      type: 'create-room',
      lobbyName: 'Persistent game',
      metadata: { chessType: 'normal-chess', modeId: 'normal-chess', modeName: 'Standard', chessTypeLabel: 'Normal Chess', timeControl: 0 },
    });
    assert.equal(room.type, 'room-created', room.message);
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackJoin = request(black, { type: 'join-room', code: room.code });
    await Promise.all([whiteStart, blackJoin]);

    const firstMove = waitForMessage(white, (message) => message.type === 'move');
    const firstPeer = waitForMessage(black, (message) => message.type === 'move');
    white.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
    await Promise.all([firstMove, firstPeer]);
    const secondMove = waitForMessage(white, (message) => message.type === 'move');
    const secondPeer = waitForMessage(black, (message) => message.type === 'move');
    black.send(JSON.stringify({ type: 'move', from: 'e7', to: 'e5' }));
    const [whitePosition] = await Promise.all([secondMove, secondPeer]);
    assert.equal(whitePosition.fen, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2');

    const whiteGames = await getJson(socialUrl('/social/games'), whiteToken);
    assert.equal(whiteGames.status, 200);
    const saved = whiteGames.body.find((game) => game.id === room.gameId);
    assert.ok(saved, 'the host should load the saved online game');
    assert.equal(saved.whiteId, authUsers.get(whiteToken).id);
    assert.equal(saved.blackId, authUsers.get(blackToken).id);
    assert.equal(saved.status, 'active');
    assert.equal(saved.currentFen, whitePosition.fen);
    assert.equal(saved.moves.length, 2);
    assert.equal(saved.plyCount, 2);
    assert.deepEqual(saved.moves.map((move) => move.from), ['e2', 'e7']);
    assert.equal(saved.initialFen, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    assert.equal(saved.metadata.actions.length, 2);
    assert.equal(saved.metadata.modeId, 'normal-chess');
    assert.ok(saved.version >= 4, `expected version to increment after create, join, and two moves: ${saved.version}`);
    assert.ok(saved.lastMoveAt, 'last move timestamp should be persisted');

    const blackGames = await getJson(socialUrl('/social/games'), blackToken);
    assert.ok(blackGames.body.some((game) => game.id === room.gameId));
    const strangerGames = await getJson(socialUrl('/social/games'), strangerToken);
    assert.equal(strangerGames.body.some((game) => game.id === room.gameId), false);

    const staleWrite = await postJson(`${authUrl}/rest/v1/rpc/openboard_save_online_game`, {
      p_user_id: authUsers.get(whiteToken).id,
      p_game: {
        id: room.gameId,
        roomCode: room.code,
        whiteId: saved.whiteId,
        blackId: saved.blackId,
        status: 'active',
        currentFen: saved.initialFen,
        moves: [],
        expectedVersion: 1,
      },
    }, 'https://sample-user.github.io', { Connection: 'close' });
    assert.equal(staleWrite.status, 400);
    assert.match(staleWrite.body.message, /changed on another device/i);
  } finally {
    white.close();
    black.close();
  }
});

test('online game state restores from persistent storage after a server restart', async () => {
  const whiteToken = createAccount('RestartWhite');
  const blackToken = createAccount('RestartBlack');
  const startServer = async () => {
    const port = await findOpenPort();
    const child = spawn(process.execPath, ['server.js'], {
      cwd: path.resolve(__dirname, '..'),
      env: {
        ...process.env,
        OPENBOARD_PORT: String(port),
        OPENBOARD_ALLOWED_ORIGINS: 'https://*.github.io',
        OPENBOARD_TRUST_PROXY: 'true',
        SUPABASE_URL: authUrl,
        SUPABASE_ANON_KEY: 'test-anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
      },
      stdio: 'ignore',
    });
    await waitForServer(port);
    return { child, port, url: `ws://127.0.0.1:${port}/ws` };
  };
  let firstServer;
  let secondServer;
  let white;
  let black;
  const stopServer = async (running) => {
    if (!running?.child || running.child.exitCode !== null || running.child.signalCode !== null) return;
    const exited = once(running.child, 'exit');
    running.child.kill('SIGTERM');
    await exited;
  };
  try {
    firstServer = await startServer();
    white = await connectWithAccessToken(whiteToken, 'RestartWhite', undefined, firstServer.url);
    black = await connectWithAccessToken(blackToken, 'RestartBlack', undefined, firstServer.url);
    const room = await request(white, { type: 'create-room', lobbyName: 'Restart room' });
    assert.equal(room.type, 'room-created', room.message);
    const whiteStart = waitForMessage(white, (message) => message.type === 'game-start');
    const blackStart = request(black, { type: 'join-room', code: room.code });
    await Promise.all([whiteStart, blackStart]);
    const whiteMove = waitForMessage(white, (message) => message.type === 'move');
    const whitePeer = waitForMessage(black, (message) => message.type === 'move');
    white.send(JSON.stringify({ type: 'move', from: 'g1', to: 'f3' }));
    await Promise.all([whiteMove, whitePeer]);
    const blackMove = waitForMessage(white, (message) => message.type === 'move');
    const blackPeer = waitForMessage(black, (message) => message.type === 'move');
    black.send(JSON.stringify({ type: 'move', from: 'g8', to: 'f6' }));
    const [savedPosition] = await Promise.all([blackMove, blackPeer]);
    white.close();
    black.close();
    white = null;
    black = null;
    await stopServer(firstServer);

    secondServer = await startServer();
    white = await connectWithAccessToken(whiteToken, 'RestartWhite', undefined, secondServer.url);
    black = await connectWithAccessToken(blackToken, 'RestartBlack', undefined, secondServer.url);
    const whiteRestored = waitForMessage(white, (message) => message.type === 'game-start');
    white.send(JSON.stringify({ type: 'join-room', code: room.code, gameId: room.gameId }));
    const restoredHost = await whiteRestored;
    assert.equal(restoredHost.gameId, room.gameId);
    assert.equal(restoredHost.fen, savedPosition.fen);
    assert.equal(restoredHost.moves.length, 2);
    assert.equal(restoredHost.color, 'w');
    const blackRestored = waitForMessage(black, (message) => message.type === 'game-start');
    black.send(JSON.stringify({ type: 'join-room', code: room.code, gameId: room.gameId }));
    const restoredGuest = await blackRestored;
    assert.equal(restoredGuest.gameId, room.gameId);
    assert.equal(restoredGuest.fen, savedPosition.fen);
    assert.deepEqual(restoredGuest.moves.map((move) => move.from), ['g1', 'g8']);
    assert.equal(restoredGuest.color, 'b');
  } finally {
    if (white) white.close();
    if (black) black.close();
    await stopServer(firstServer);
    await stopServer(secondServer);
  }
});
