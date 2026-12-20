import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const schema = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261219_openboard_social_hub.sql', import.meta.url), 'utf8');
const notificationMigration = await readFile(new URL('../supabase/migrations/20261219_notification_hide_resolution.sql', import.meta.url), 'utf8');
const unificationMigration = await readFile(new URL('../supabase/migrations/20261219_notification_unification.sql', import.meta.url), 'utf8');
const persistenceMigration = await readFile(new URL('../supabase/migrations/20261219_online_game_persistence.sql', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const htmlSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const serverSource = await readFile(new URL('../server/server.js', import.meta.url), 'utf8');

test('existing profile, username, trigger, and RLS SQL is preserved', () => {
  assert.match(schema, /create table if not exists public\.profiles/i);
  assert.match(schema, /username_key text not null unique/i);
  assert.match(schema, /profiles_username_format check \(username ~ '\^\[A-Za-z0-9_\]\{3,20\}\$'\)/i);
  assert.match(schema, /create policy "Usernames are visible to everyone"/i);
  assert.match(schema, /alter table public\.profiles enable row level security/i);
  assert.match(schema, /revoke insert, update, delete on public\.profiles from anon, authenticated/i);
  assert.match(schema, /claim_openboard_username\(\)/i);
  assert.match(schema, /raise exception 'username_taken'/i);
  assert.match(schema, /after insert on auth\.users/i);
  assert.doesNotMatch(migration, /drop table/i);
  assert.doesNotMatch(migration, /truncate/i);
});

test('social tables, challenge fields, statuses, and RLS exist', () => {
  for (const table of ['game_challenges', 'online_games', 'notifications']) {
    assert.match(schema, new RegExp(`create table if not exists public\\.${table}`, 'i'));
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
  }
  assert.match(schema, /add column if not exists metadata jsonb/i);
  assert.match(schema, /add column if not exists game_id uuid/i);
  assert.match(schema, /add column if not exists cancelled_at timestamptz/i);
  assert.match(schema, /check \(status in \('pending', 'accepted', 'declined', 'cancelled', 'expired'\)\)/i);
  assert.match(schema, /game_challenges_one_game/i);
  assert.match(schema, /notifications_idempotent_event unique \(recipient_id, event_key\)/i);
  assert.match(schema, /revoke all on public\.online_games, public\.notifications from public, anon, authenticated/i);
});

test('challenge RPCs enforce ownership, expiry, cancellation, and one game', () => {
  assert.match(schema, /where id = p_challenge_id and recipient_id = p_user_id and status = 'pending'[\s\S]*?for update/i);
  assert.match(schema, /if challenge\.expires_at <= now\(\) then[\s\S]*?status = 'expired'/i);
  assert.match(schema, /where id = p_challenge_id and sender_id = p_user_id and status = 'pending'[\s\S]*?for update/i);
  assert.match(schema, /if p_accept then[\s\S]*?v_game_id := gen_random_uuid\(\)[\s\S]*?insert into public\.online_games/i);
  assert.match(schema, /update public\.game_challenges[\s\S]*?set status = 'accepted', game_id = v_game_id/i);
  assert.match(schema, /'status', 'cancelled'/i);
  assert.match(schema, /v_status := case when p_accept then 'accepted' else 'declined' end/i);
  assert.match(schema, /jsonb_build_object\('status', v_status, 'gameId', v_game_id\)/i);
});

test('security definer functions use safe search paths and server-only grants', () => {
  const functionBodies = [...schema.matchAll(/create or replace function public\.([a-z_]+)\(([\s\S]*?)\)\s*returns[\s\S]*?as \$\$([\s\S]*?)\$\$;/gi)];
  assert.ok(functionBodies.length >= 12, 'expected all social and profile functions');
  for (const [, name, , body] of functionBodies) {
    if (/security definer/i.test(body)) {
      assert.match(body, /set search_path = ''/i, `${name} must use an empty search path`);
    }
  }
  for (const fn of [
    'openboard_social_overview\\(uuid\\)',
    'openboard_list_notifications\\(uuid\\)',
    'openboard_mark_notifications_read\\(uuid, uuid\\[\\], boolean\\)',
    'openboard_create_game_challenge\\(uuid, text, text, text, timestamptz, jsonb\\)',
    'openboard_respond_game_challenge\\(uuid, uuid, boolean\\)',
    'openboard_cancel_game_challenge\\(uuid, uuid\\)',
    'openboard_save_online_game\\(uuid, jsonb\\)',
    'openboard_load_online_games\\(uuid\\)',
  ]) {
    assert.match(schema, new RegExp(`revoke all on function public\\.${fn} from public, anon, authenticated`, 'i'));
    assert.match(schema, new RegExp(`grant execute on function public\\.${fn} to service_role`, 'i'));
  }
  assert.match(schema, /alter publication supabase_realtime add table public\.notifications/i);
});

test('notifications have separate read, hidden, and resolved states and only Hide can change them', () => {
  for (const source of [schema, notificationMigration]) {
    assert.match(source, /hidden_at timestamptz/i);
    assert.match(source, /resolved_at timestamptz/i);
    assert.match(source, /notifications_active[\s\S]*?hidden_at is null and resolved_at is null/i);
    assert.match(source, /function public\.openboard_hide_notifications/i);
    assert.match(source, /set hidden_at = coalesce\(hidden_at, now\(\)\)[\s\S]*?read_at = coalesce\(read_at, now\(\)\)[\s\S]*?where recipient_id = p_user_id[\s\S]*?resolved_at is null/i);
    assert.doesNotMatch(source.replace(/create or replace function public\.openboard_hide_notifications[\s\S]*?\n\$\$;/i, ''), /function public\.openboard_hide_notifications[\s\S]*?update public\.game_challenges/i);
  }
  const hideBody = schema.match(/create or replace function public\.openboard_hide_notifications[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.doesNotMatch(hideBody, /game_challenges|online_games/i);
  assert.match(schema, /revoke all on function public\.openboard_hide_notifications\(uuid, uuid\[\]\) from public, anon, authenticated/i);
  assert.match(schema, /grant execute on function public\.openboard_hide_notifications\(uuid, uuid\[\]\) to service_role/i);
  assert.match(notificationMigration, /grant execute on function public\.openboard_hide_notifications\(uuid, uuid\[\]\) to service_role/i);
  assert.doesNotMatch(notificationMigration, /drop table|truncate/i);
});

test('challenge outcomes resolve linked notifications and active lists hide hidden or resolved rows', () => {
  const listBody = schema.match(/create or replace function public\.openboard_list_notifications[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.match(listBody, /update public\.game_challenges[\s\S]*?set status = 'expired'[\s\S]*?expires_at <= now\(\)/i);
  assert.match(listBody, /update public\.notifications as notification[\s\S]*?set resolved_at = now\(\)[\s\S]*?challenge\.status <> 'pending'/i);
  assert.match(listBody, /notification\.hidden_at is null[\s\S]*?notification\.resolved_at is null[\s\S]*?challenge\.status = 'pending'/i);
  const cancelBody = schema.match(/create or replace function public\.openboard_cancel_game_challenge[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.match(cancelBody, /set status = 'cancelled'[\s\S]*?update public\.notifications[\s\S]*?set resolved_at = now\(\)[\s\S]*?where challenge_id = challenge\.id/i);
  assert.doesNotMatch(cancelBody, /openboard_create_notification/i);
  const respondBodies = [...schema.matchAll(/create or replace function public\.openboard_respond_game_challenge[\s\S]*?\n\$\$;/gi)].map((match) => match[0]);
  assert.ok(respondBodies.length >= 1);
  for (const body of respondBodies) {
    assert.ok((body.match(/set resolved_at = now\(\)/gi) || []).length >= 2, 'respond must resolve on expiry and on final status');
    assert.match(body, /set status = (?:v_status|'accepted'|'declined')[\s\S]*?update public\.notifications[\s\S]*?set resolved_at = now\(\)[\s\S]*?where challenge_id = challenge\.id/i);
  }
  const overviewBody = schema.match(/create or replace function public\.openboard_social_overview[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.match(overviewBody, /set status = 'expired'[\s\S]*?expires_at <= now\(\)[\s\S]*?set resolved_at = now\(\)[\s\S]*?challenge\.status <> 'pending'/i);
  const createBody = schema.match(/create or replace function public\.openboard_create_game_challenge\([\s\S]*?p_metadata jsonb[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.match(createBody, /with expired as \([\s\S]*?set status = 'expired'[\s\S]*?update public\.notifications[\s\S]*?set resolved_at = now\(\)/i);
  const closeBody = schema.match(/create or replace function public\.openboard_close_rematch_challenge[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.match(closeBody, /set status = 'expired'[\s\S]*?update public\.notifications[\s\S]*?set resolved_at = now\(\)/i);
  const blockBody = schema.match(/create or replace function public\.openboard_block_user[\s\S]*?\n\$\$;/i)?.[0] || '';
  assert.match(blockBody, /with expired as \([\s\S]*?set status = 'expired'[\s\S]*?update public\.notifications[\s\S]*?set resolved_at = now\(\)/i);
});

test('notification unification migration repairs stale rows, adds trigger resolution, and enables secure Realtime', () => {
  for (const source of [schema, unificationMigration]) {
    assert.match(source, /create or replace function public\.openboard_resolve_challenge_notifications\(\)/i);
    assert.match(source, /if new\.status <> 'pending' or new\.expires_at <= now\(\) then[\s\S]*?update public\.notifications[\s\S]*?set resolved_at = coalesce\(resolved_at, now\(\)\)/i);
    assert.match(source, /drop trigger if exists openboard_challenge_status_resolution on public\.game_challenges/i);
    assert.match(source, /create trigger openboard_challenge_status_resolution[\s\S]*?after update of status, expires_at on public\.game_challenges/i);
    assert.match(source, /grant select on public\.notifications to authenticated/i);
    assert.match(source, /create policy "Users can read own notifications"[\s\S]*?recipient_id = auth\.uid\(\)/i);
    assert.match(source, /grant select on public\.game_challenges to authenticated/i);
    assert.match(source, /create policy "Users can read own challenges"[\s\S]*?sender_id = auth\.uid\(\) or recipient_id = auth\.uid\(\)/i);
    assert.match(source, /notifications_challenge_reference_check[\s\S]*?type !~ '\^challenge_' or challenge_id is not null/i);
    assert.match(source, /notifications_one_active_challenge_received/i);
    assert.match(source, /alter publication supabase_realtime add table public\.game_challenges/i);
  }
  assert.match(unificationMigration, /update public\.notifications as notification[\s\S]*?set resolved_at = coalesce\(notification\.resolved_at, now\(\)\)[\s\S]*?challenge\.status = 'pending'[\s\S]*?challenge\.expires_at > now\(\)/i);
  assert.match(unificationMigration, /notification\.type = 'challenge_received' and challenge\.recipient_id = notification\.recipient_id/i);
  assert.match(unificationMigration, /notification\.type <> 'challenge_received' and challenge\.sender_id = notification\.recipient_id/i);
});

test('one shared notification service is used by both panels, My Games, and Realtime', () => {
  assert.match(mainSource, /const notificationStore = \{/);
  assert.match(mainSource, /function syncNotificationCenter\(/);
  assert.match(mainSource, /function renderNotificationPanels\(/);
  assert.match(mainSource, /function renderTopbarNotifications\(\) \{\s*renderNotificationPanels\(\);/);
  assert.match(mainSource, /function renderSocialNotifications\(\) \{\s*renderNotificationPanels\(\);/);
  assert.match(mainSource, /function openNotificationPanel\(placement = 'topbar'\)/);
  assert.match(mainSource, /function renderChallengesPage\(/);
  assert.match(mainSource, /function updateChallengeBadge\(/);
  assert.match(htmlSource, /id="notification-mark-all"/);
  assert.match(htmlSource, /id="notification-view-challenges"/);
  assert.match(htmlSource, /id="challenges-page"/);
  assert.doesNotMatch(htmlSource, /id="social-notifications-list"/);
  assert.doesNotMatch(htmlSource, /data-my-games-tab="(?:received|sent)"/);
  assert.match(mainSource, /if \(panelName === 'notifications'\) \{\s*openNotificationPanel\('sidebar'\);/);
  assert.doesNotMatch(mainSource, /if \(activeSocialPanel === 'notifications' && notificationStore\.status === 'ready'\)/);
  assert.match(mainSource, /function getUnreadNotificationCount\(/);
  assert.match(mainSource, /updateNotificationBadges[\s\S]*?#notification-bell-badge[\s\S]*?data-social-badge="notifications"/);
  assert.doesNotMatch(mainSource, /derivedChallengeNotifications|let socialNotifications|persistentNotificationsAvailable/);
  assert.match(mainSource, /requestSocialApi\('\/social\/notifications\/sync'\)/);
  assert.match(mainSource, /function connectNotificationRealtime\(/);
  assert.match(mainSource, /postgres_changes: \[\{[\s\S]*?table: 'notifications'[\s\S]*?filter: `recipient_id=eq\.\$\{userId\}`[\s\S]*?table: 'game_challenges'/);
  assert.match(mainSource, /event: 'phx_join'/);
  assert.match(mainSource, /event: 'phx_leave'/);
  assert.match(mainSource, /serverNow/);
  assert.match(mainSource, /function stopNotificationRealtime\(/);
  assert.match(mainSource, /addEventListener\('beforeunload', stopNotificationRealtime\)/);
  assert.match(mainSource, /notificationStore\.status === 'error'/);
  assert.match(mainSource, /myGamesChallengeError/);
  assert.match(serverSource, /requestUrl\.pathname === '\/social\/notifications\/sync'/);
  assert.match(serverSource, /serverNow: new Date\(\)\.toISOString\(\)/);
});

test('persistence migration keeps current challenge metadata, notifications, game creation, and Realtime identity', () => {
  assert.match(persistenceMigration, /p_metadata jsonb default '\{\}'::jsonb/);
  assert.match(persistenceMigration, /perform public\.openboard_create_notification/);
  assert.match(persistenceMigration, /v_game_id := gen_random_uuid\(\)/);
  assert.match(persistenceMigration, /insert into public\.online_games/);
  assert.match(persistenceMigration, /set status = 'accepted', game_id = v_game_id/);
  assert.match(persistenceMigration, /expectedVersion/);
  assert.match(persistenceMigration, /'winnerId', game\.winner_id/);
  assert.match(persistenceMigration, /replica identity full/i);
  assert.match(persistenceMigration, /openboard_challenge_status_resolution/i);
});

test('existing-installation migration contains the complete social hub extension', () => {
  for (const object of [
    'alter table public.game_challenges',
    'create table if not exists public.online_games',
    'create table if not exists public.notifications',
    'create or replace function public.openboard_create_notification',
    'create or replace function public.openboard_list_notifications',
    'create or replace function public.openboard_mark_notifications_read',
    'create or replace function public.openboard_create_game_challenge',
    'create or replace function public.openboard_respond_game_challenge',
    'create or replace function public.openboard_cancel_game_challenge',
    'create or replace function public.openboard_save_online_game',
    'create or replace function public.openboard_load_online_games',
    'grant execute on function public.openboard_save_online_game(uuid, jsonb) to service_role',
    'alter publication supabase_realtime add table public.notifications',
  ]) {
    assert.match(migration, new RegExp(object.replace(/[()]/g, '\\$&'), 'i'));
  }
});
