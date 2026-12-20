-- OpenBoard Chess social hub migration (safe to run more than once).
-- Preserves public.profiles, username validation, the username claim trigger, and existing rows.
-- Apply this file to an existing Supabase project in the SQL Editor, or run supabase/schema.sql for a fresh project.

-- Online game hub: challenge metadata, cancellation, persistent games, and notifications.
alter table public.game_challenges
  add column if not exists metadata jsonb not null default '{}'::jsonb;
alter table public.game_challenges
  add column if not exists game_id uuid;
alter table public.game_challenges
  add column if not exists cancelled_at timestamptz;
alter table public.game_challenges
  drop constraint if exists game_challenges_status_check;
alter table public.game_challenges
  add constraint game_challenges_status_check
  check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired'));

create table if not exists public.online_games (
  id uuid primary key,
  room_code text not null,
  white_id uuid not null references public.profiles (id) on delete cascade,
  black_id uuid references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  variant jsonb not null default '{}'::jsonb,
  initial_fen text,
  initial_piece_ids jsonb not null default '{}'::jsonb,
  current_fen text,
  moves jsonb not null default '[]'::jsonb,
  turn text not null default 'w',
  clocks jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  result text,
  termination text,
  winner_id uuid references public.profiles (id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint online_games_distinct_players check (black_id is null or white_id <> black_id)
);

create index if not exists online_games_white_active
  on public.online_games (white_id, updated_at desc);
create index if not exists online_games_black_active
  on public.online_games (black_id, updated_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  event_key text not null,
  type text not null,
  challenge_id uuid references public.game_challenges (id) on delete set null,
  game_id uuid,
  message text not null,
  nav_target text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_idempotent_event unique (recipient_id, event_key)
);

create index if not exists notifications_recipient_recent
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread
  on public.notifications (recipient_id, created_at desc) where read_at is null;
create unique index if not exists game_challenges_one_game
  on public.game_challenges (game_id) where game_id is not null;

alter table public.online_games enable row level security;
alter table public.notifications enable row level security;
revoke all on public.online_games, public.notifications from public, anon, authenticated;
grant select, insert, update, delete on public.online_games, public.notifications to service_role;

create or replace function public.openboard_create_notification(
  p_recipient_id uuid,
  p_event_key text,
  p_type text,
  p_sender_id uuid,
  p_challenge_id uuid,
  p_game_id uuid,
  p_message text,
  p_nav_target text,
  p_data jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted public.notifications%rowtype;
begin
  insert into public.notifications (
    recipient_id, sender_id, event_key, type, challenge_id, game_id, message, nav_target, data
  ) values (
    p_recipient_id, p_sender_id, p_event_key, p_type, p_challenge_id, p_game_id,
    left(coalesce(p_message, ''), 240), p_nav_target, coalesce(p_data, '{}'::jsonb)
  )
  on conflict (recipient_id, event_key) do nothing
  returning * into inserted;
  if inserted.id is null then
    select * into inserted from public.notifications
    where recipient_id = p_recipient_id and event_key = p_event_key limit 1;
  end if;
  return jsonb_build_object('id', inserted.id, 'duplicate', inserted.created_at < now() - interval '1 second');
end;
$$;

create or replace function public.openboard_list_notifications(p_user_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', notification.id,
    'type', notification.type,
    'senderId', notification.sender_id,
    'senderUsername', sender.username,
    'senderCountryCode', sender.country_code,
    'senderAvatarData', sender.avatar_data,
    'challengeId', notification.challenge_id,
    'gameId', notification.game_id,
    'message', notification.message,
    'navTarget', notification.nav_target,
    'data', notification.data,
    'read', notification.read_at is not null,
    'createdAt', notification.created_at
  ) order by notification.created_at desc), '[]'::jsonb)
  from public.notifications as notification
  left join public.profiles as sender on sender.id = notification.sender_id
  where notification.recipient_id = p_user_id
    and notification.created_at >= now() - interval '30 days';
$$;

create or replace function public.openboard_mark_notifications_read(
  p_user_id uuid,
  p_notification_ids uuid[] default null,
  p_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  marked integer;
begin
  update public.notifications
  set read_at = now()
  where recipient_id = p_user_id
    and read_at is null
    and (p_all = true or id = any(coalesce(p_notification_ids, array[]::uuid[])));
  get diagnostics marked = row_count;
  return jsonb_build_object('marked', marked);
end;
$$;

create or replace function public.openboard_create_game_challenge(
  p_sender_id uuid,
  p_username_key text,
  p_challenge_type text,
  p_room_code text,
  p_scheduled_at timestamptz,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient public.profiles%rowtype;
  inserted_challenge public.game_challenges%rowtype;
  v_user_low uuid;
  v_user_high uuid;
  v_expires_at timestamptz;
  v_metadata jsonb;
begin
  select * into recipient from public.profiles where username_key = lower(p_username_key);
  if recipient.id is null then
    raise exception 'No player was found with that username.';
  end if;
  if recipient.id = p_sender_id then
    raise exception 'You cannot challenge yourself.';
  end if;
  if exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_sender_id and block.blocked_id = recipient.id)
      or (block.blocker_id = recipient.id and block.blocked_id = p_sender_id)
  ) then
    raise exception 'This player cannot receive a challenge.';
  end if;
  if p_challenge_type in ('now', 'rematch') then
    if p_room_code is null or p_room_code !~ '^[A-Z0-9]{6}$' or p_scheduled_at is not null then
      raise exception 'Create a valid private room before sending this challenge.';
    end if;
    v_expires_at := now() + case when p_challenge_type = 'rematch'
      then interval '30 minutes' else interval '24 hours' end;
  elsif p_challenge_type = 'scheduled' then
    if p_room_code is not null or p_scheduled_at is null or p_scheduled_at <= now() then
      raise exception 'Choose a future date and time for the scheduled challenge.';
    end if;
    v_expires_at := p_scheduled_at + interval '1 day';
  else
    raise exception 'Choose play now, rematch, or schedule a challenge.';
  end if;

  v_metadata := case when p_metadata is null or jsonb_typeof(p_metadata) <> 'object'
    then '{}'::jsonb
    else jsonb_build_object(
      'chessType', left(coalesce(p_metadata->>'chessType', 'normal-chess'), 60),
      'modeId', left(coalesce(p_metadata->>'modeId', ''), 60),
      'boardSize', greatest(8, least(20, coalesce((p_metadata->>'boardSize')::int, 8))),
      'pieceCount', greatest(0, least(400, coalesce((p_metadata->>'pieceCount')::int, 32))),
      'colorPreference', left(coalesce(p_metadata->>'colorPreference', 'random'), 10),
      'timeControl', greatest(0, least(3600, coalesce((p_metadata->>'timeControl')::int, 300))),
      'variant', coalesce(p_metadata->'variant', '{}'::jsonb),
      'config', coalesce(p_metadata->'config', '{}'::jsonb)
    ) end;

  v_user_low := least(p_sender_id, recipient.id);
  v_user_high := greatest(p_sender_id, recipient.id);
  perform pg_advisory_xact_lock(hashtextextended(v_user_low::text || ':' || v_user_high::text, 0));
  update public.game_challenges
  set status = 'expired', updated_at = now()
  where sender_id = p_sender_id and recipient_id = recipient.id
    and status = 'pending' and expires_at <= now();
  select * into inserted_challenge
  from public.game_challenges
  where sender_id = p_sender_id and recipient_id = recipient.id and status = 'pending'
  limit 1;
  if inserted_challenge.id is not null then
    return jsonb_build_object(
      'status', 'already_pending',
      'id', inserted_challenge.id,
      'challengeType', inserted_challenge.challenge_type,
      'roomCode', inserted_challenge.room_code
    );
  end if;

  insert into public.game_challenges (
    sender_id, recipient_id, challenge_type, room_code, scheduled_at, expires_at, metadata
  ) values (
    p_sender_id, recipient.id, p_challenge_type, p_room_code, p_scheduled_at, v_expires_at, v_metadata
  )
  returning * into inserted_challenge;

  perform public.openboard_create_notification(
    recipient.id,
    'challenge:' || inserted_challenge.id || ':received',
    'challenge_received',
    p_sender_id,
    inserted_challenge.id,
    null,
    (select username from public.profiles where id = p_sender_id) || ' sent you a challenge.',
    '/my-games?tab=received',
    v_metadata
  );
  return jsonb_build_object('status', 'sent', 'id', inserted_challenge.id);
end;
$$;

create or replace function public.openboard_respond_game_challenge(
  p_user_id uuid,
  p_challenge_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  challenge public.game_challenges%rowtype;
  v_status text;
  v_actor text;
  v_game_id uuid;
  v_white_id uuid;
  v_black_id uuid;
  v_room_code text;
begin
  select * into challenge
  from public.game_challenges
  where id = p_challenge_id and recipient_id = p_user_id and status = 'pending'
  for update;
  if challenge.id is null then
    raise exception 'That challenge is no longer available.';
  end if;
  if exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_user_id and block.blocked_id = challenge.sender_id)
      or (block.blocker_id = challenge.sender_id and block.blocked_id = p_user_id)
  ) then
    raise exception 'That challenge is no longer available.';
  end if;
  if challenge.expires_at <= now() then
    update public.game_challenges set status = 'expired', updated_at = now() where id = challenge.id;
    raise exception 'That challenge has expired.';
  end if;

  v_status := case when p_accept then 'accepted' else 'declined' end;
  v_game_id := challenge.game_id;
  if p_accept then
    if v_game_id is null then
      v_game_id := gen_random_uuid();
    end if;
    -- The sender's requested color is honored. Random uses the sender as White.
    if coalesce(challenge.metadata->>'colorPreference', 'random') = 'b' then
      v_white_id := challenge.recipient_id;
      v_black_id := challenge.sender_id;
    else
      v_white_id := challenge.sender_id;
      v_black_id := challenge.recipient_id;
    end if;
    v_room_code := coalesce(
      nullif(challenge.room_code, ''),
      upper(substr(replace(v_game_id::text, '-', ''), 1, 6))
    );
    insert into public.online_games (
      id, room_code, white_id, black_id, status, variant, initial_fen,
      initial_piece_ids, metadata, turn
    ) values (
      v_game_id,
      v_room_code,
      v_white_id,
      v_black_id,
      'active',
      coalesce(challenge.metadata->'variant', '{}'::jsonb),
      challenge.metadata->'config'->>'initialFen',
      '{}'::jsonb,
      coalesce(challenge.metadata, '{}'::jsonb),
      'w'
    ) on conflict (id) do nothing;
    update public.game_challenges
    set status = 'accepted', game_id = v_game_id, updated_at = now()
    where id = challenge.id;
  else
    update public.game_challenges
    set status = 'declined', updated_at = now()
    where id = challenge.id;
  end if;
  select username into v_actor from public.profiles where id = p_user_id;
  perform public.openboard_create_notification(
    challenge.sender_id,
    'challenge:' || challenge.id || ':' || v_status,
    case when p_accept then 'challenge_accepted' else 'challenge_denied' end,
    p_user_id,
    challenge.id,
    v_game_id,
    v_actor || case when p_accept then ' accepted your challenge.' else ' declined your challenge.' end,
    case when p_accept then '/my-games?tab=active' else '/my-games?tab=sent' end,
    challenge.metadata
  );
  return jsonb_build_object('status', v_status, 'gameId', v_game_id);
end;
$$;

create or replace function public.openboard_cancel_game_challenge(
  p_user_id uuid,
  p_challenge_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  challenge public.game_challenges%rowtype;
  v_actor text;
begin
  select * into challenge
  from public.game_challenges
  where id = p_challenge_id and sender_id = p_user_id and status = 'pending'
  for update;
  if challenge.id is null then
    raise exception 'Only a pending challenge sent by you can be cancelled.';
  end if;
  if challenge.expires_at <= now() then
    update public.game_challenges set status = 'expired', updated_at = now() where id = challenge.id;
    raise exception 'That challenge has already expired.';
  end if;
  update public.game_challenges
  set status = 'cancelled', cancelled_at = now(), updated_at = now()
  where id = challenge.id;
  select username into v_actor from public.profiles where id = p_user_id;
  perform public.openboard_create_notification(
    challenge.recipient_id,
    'challenge:' || challenge.id || ':cancelled',
    'challenge_cancelled',
    p_user_id,
    challenge.id,
    null,
    v_actor || ' cancelled their challenge.',
    '/my-games?tab=received',
    challenge.metadata
  );
  return jsonb_build_object('status', 'cancelled', 'id', challenge.id);
end;
$$;

create or replace function public.openboard_save_online_game(
  p_user_id uuid,
  p_game jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_white uuid;
  v_black uuid;
  saved public.online_games%rowtype;
begin
  v_id := (p_game->>'id')::uuid;
  v_white := (p_game->>'whiteId')::uuid;
  v_black := nullif(p_game->>'blackId', '')::uuid;
  if v_white is null or (v_white <> p_user_id and coalesce(v_black, v_white) <> p_user_id) then
    raise exception 'You can only save games you play in.';
  end if;
  insert into public.online_games (
    id, room_code, white_id, black_id, status, variant, initial_fen, initial_piece_ids,
    current_fen, moves, turn, clocks, metadata, result, termination, winner_id, completed_at, updated_at
  ) values (
    v_id,
    left(coalesce(p_game->>'roomCode', ''), 12),
    v_white,
    v_black,
    coalesce(nullif(p_game->>'status', ''), 'active'),
    coalesce(p_game->'variant', '{}'::jsonb),
    p_game->>'initialFen',
    coalesce(p_game->'initialPieceIds', '{}'::jsonb),
    p_game->>'currentFen',
    coalesce(p_game->'moves', '[]'::jsonb),
    coalesce(nullif(p_game->>'turn', ''), 'w'),
    coalesce(p_game->'clocks', '{}'::jsonb),
    coalesce(p_game->'metadata', '{}'::jsonb),
    p_game->>'result',
    p_game->>'termination',
    nullif(p_game->>'winnerId', '')::uuid,
    case when coalesce(p_game->>'status', 'active') <> 'active' then now() else null end,
    now()
  )
  on conflict (id) do update set
    status = excluded.status,
    current_fen = excluded.current_fen,
    moves = excluded.moves,
    turn = excluded.turn,
    clocks = excluded.clocks,
    metadata = excluded.metadata,
    result = excluded.result,
    termination = excluded.termination,
    winner_id = excluded.winner_id,
    completed_at = coalesce(excluded.completed_at, public.online_games.completed_at),
    version = public.online_games.version + 1,
    updated_at = now()
  where p_user_id in (public.online_games.white_id, coalesce(public.online_games.black_id, public.online_games.white_id))
  returning * into saved;
  if saved.id is null then
    raise exception 'That game could not be saved.';
  end if;
  return jsonb_build_object('id', saved.id, 'version', saved.version, 'status', saved.status);
end;
$$;

create or replace function public.openboard_load_online_games(p_user_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', game.id,
    'roomCode', game.room_code,
    'whiteId', game.white_id,
    'whiteUsername', white.username,
    'blackId', game.black_id,
    'blackUsername', black.username,
    'status', game.status,
    'variant', game.variant,
    'initialFen', game.initial_fen,
    'initialPieceIds', game.initial_piece_ids,
    'currentFen', game.current_fen,
    'moves', game.moves,
    'turn', game.turn,
    'clocks', game.clocks,
    'metadata', game.metadata,
    'result', game.result,
    'termination', game.termination,
    'version', game.version,
    'createdAt', game.created_at,
    'updatedAt', game.updated_at,
    'completedAt', game.completed_at
  ) order by game.updated_at desc), '[]'::jsonb)
  from public.online_games as game
  join public.profiles as white on white.id = game.white_id
  left join public.profiles as black on black.id = game.black_id
  where game.white_id = p_user_id or game.black_id = p_user_id;
$$;

-- Server-only execution for every social RPC. Supabase's default function
-- privileges allow PUBLIC execution, so revoke them explicitly after the last
-- function definition and grant only to the server's service role.
revoke all on function public.claim_openboard_username() from public, anon, authenticated;
revoke all on function public.openboard_social_overview(uuid) from public, anon, authenticated;
revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_cancel_game_challenge(uuid, uuid) from public, anon, authenticated;
revoke all on function public.openboard_close_rematch_challenge(uuid, uuid) from public, anon, authenticated;
revoke all on function public.openboard_load_online_game_history(uuid) from public, anon, authenticated;
revoke all on function public.openboard_send_friend_request(uuid, text) from public, anon, authenticated;
revoke all on function public.openboard_respond_friend_request(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_send_direct_message(uuid, text, text) from public, anon, authenticated;
revoke all on function public.openboard_load_direct_messages(uuid, uuid) from public, anon, authenticated;
revoke all on function public.openboard_set_profile_country(uuid, text) from public, anon, authenticated;
revoke all on function public.openboard_update_profile(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.openboard_block_user(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.settle_openboard_rated_game(uuid, uuid, numeric, uuid, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.openboard_create_notification(uuid, text, text, uuid, uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_list_notifications(uuid) from public, anon, authenticated;
revoke all on function public.openboard_mark_notifications_read(uuid, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.openboard_save_online_game(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_load_online_games(uuid) from public, anon, authenticated;
grant execute on function public.claim_openboard_username() to service_role;
grant execute on function public.openboard_social_overview(uuid) to service_role;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_cancel_game_challenge(uuid, uuid) to service_role;
grant execute on function public.openboard_close_rematch_challenge(uuid, uuid) to service_role;
grant execute on function public.openboard_load_online_game_history(uuid) to service_role;
grant execute on function public.openboard_send_friend_request(uuid, text) to service_role;
grant execute on function public.openboard_respond_friend_request(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_send_direct_message(uuid, text, text) to service_role;
grant execute on function public.openboard_load_direct_messages(uuid, uuid) to service_role;
grant execute on function public.openboard_set_profile_country(uuid, text) to service_role;
grant execute on function public.openboard_update_profile(uuid, text, text, text) to service_role;
grant execute on function public.openboard_block_user(uuid, text, boolean) to service_role;
grant execute on function public.settle_openboard_rated_game(uuid, uuid, numeric, uuid, text, text, text, boolean) to service_role;
grant execute on function public.openboard_create_notification(uuid, text, text, uuid, uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.openboard_list_notifications(uuid) to service_role;
grant execute on function public.openboard_mark_notifications_read(uuid, uuid[], boolean) to service_role;
grant execute on function public.openboard_save_online_game(uuid, jsonb) to service_role;
grant execute on function public.openboard_load_online_games(uuid) to service_role;

-- Realtime notifications for signed-in users. Rows stay protected by RLS and
-- are normally read through the authenticated server endpoint.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
    ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;
