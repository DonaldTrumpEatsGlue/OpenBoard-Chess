-- Authoritative online game-session persistence: starting configuration, full
-- committed state, clocks, result, optimistic version checks, and challenge game IDs.
-- Repeatable and additive; it does not remove existing games or profiles.

alter table public.online_games add column if not exists ply_count integer not null default 0;
alter table public.online_games add column if not exists last_move_at timestamptz;

alter table public.notifications replica identity full;
alter table public.game_challenges replica identity full;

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
      'gameId', case when coalesce(p_metadata->>'gameId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then p_metadata->>'gameId' else null end,
      'variant', coalesce(p_metadata->'variant', '{}'::jsonb),
      'config', coalesce(p_metadata->'config', '{}'::jsonb)
    ) end;

  v_user_low := least(p_sender_id, recipient.id);
  v_user_high := greatest(p_sender_id, recipient.id);
  perform pg_advisory_xact_lock(hashtextextended(v_user_low::text || ':' || v_user_high::text, 0));
  with expired as (
    update public.game_challenges
    set status = 'expired', updated_at = now()
    where sender_id = p_sender_id and recipient_id = recipient.id
      and status = 'pending' and expires_at <= now()
    returning id
  )
  update public.notifications as notification
  set resolved_at = now()
  where notification.challenge_id in (select id from expired)
    and notification.resolved_at is null;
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
    update public.notifications set resolved_at = now()
    where challenge_id = challenge.id and resolved_at is null;
    raise exception 'That challenge has expired.';
  end if;

  v_status := case when p_accept then 'accepted' else 'declined' end;
  v_game_id := challenge.game_id;
  if p_accept then
    if v_game_id is null then
      if coalesce(challenge.metadata->>'gameId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        v_game_id := (challenge.metadata->>'gameId')::uuid;
      else
        v_game_id := gen_random_uuid();
      end if;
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
      initial_piece_ids, current_fen, moves, metadata, turn, clocks, ply_count,
      last_move_at, updated_at
    ) values (
      v_game_id,
      v_room_code,
      v_white_id,
      v_black_id,
      'active',
      coalesce(challenge.metadata->'variant', '{}'::jsonb),
      coalesce(challenge.metadata->'config'->>'initialFen', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
      coalesce(challenge.metadata->'config'->'initialPieceIds', '{}'::jsonb),
      coalesce(challenge.metadata->'config'->>'initialFen', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
      '[]'::jsonb,
      coalesce(challenge.metadata, '{}'::jsonb),
      'w',
      '{}'::jsonb,
      0,
      now(),
      now()
    ) on conflict (id) do update set
      black_id = coalesce(public.online_games.black_id, excluded.black_id),
      updated_at = now();
    update public.game_challenges
    set status = 'accepted', game_id = v_game_id, updated_at = now()
    where id = challenge.id;
  else
    update public.game_challenges
    set status = 'declined', updated_at = now()
    where id = challenge.id;
  end if;
  update public.notifications
  set resolved_at = now()
  where challenge_id = challenge.id and resolved_at is null;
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
    update public.notifications set resolved_at = now()
    where challenge_id = challenge.id and resolved_at is null;
    raise exception 'That challenge has already expired.';
  end if;
  update public.game_challenges
  set status = 'cancelled', cancelled_at = now(), updated_at = now()
  where id = challenge.id;
  update public.notifications
  set resolved_at = now()
  where challenge_id = challenge.id and resolved_at is null;
  return jsonb_build_object('status', 'cancelled', 'id', challenge.id);
end;
$$;

create or replace function public.openboard_resolve_challenge_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'pending' or new.expires_at <= now() then
    update public.notifications
    set resolved_at = coalesce(resolved_at, now())
    where challenge_id = new.id and resolved_at is null;
  end if;
  return new;
end;
$$;

drop trigger if exists openboard_challenge_status_resolution on public.game_challenges;
create trigger openboard_challenge_status_resolution
after update of status, expires_at on public.game_challenges
for each row execute function public.openboard_resolve_challenge_notifications();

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
  v_status text;
  v_expected integer;
  v_ply_count integer;
  v_last_move_at timestamptz;
  saved public.online_games%rowtype;
begin
  v_id := (p_game->>'id')::uuid;
  v_white := (p_game->>'whiteId')::uuid;
  v_black := nullif(p_game->>'blackId', '')::uuid;
  v_status := coalesce(nullif(p_game->>'status', ''), 'active');
  if v_status not in ('active', 'completed', 'abandoned') then
    raise exception 'Invalid game status.';
  end if;
  if v_white is null or (v_white <> p_user_id and coalesce(v_black, v_white) <> p_user_id) then
    raise exception 'You can only save games you play in.';
  end if;
  v_expected := nullif(p_game->>'expectedVersion', '')::integer;
  v_ply_count := coalesce(
    nullif(p_game->>'plyCount', '')::integer,
    jsonb_array_length(coalesce(case when jsonb_typeof(p_game->'moves') = 'array' then p_game->'moves' else '[]'::jsonb end, '[]'::jsonb))
  );
  v_last_move_at := case when nullif(p_game->>'lastMoveAt', '') is null then null else (p_game->>'lastMoveAt')::timestamptz end;
  insert into public.online_games (
    id, room_code, white_id, black_id, status, variant, initial_fen, initial_piece_ids,
    current_fen, moves, turn, clocks, metadata, result, termination, winner_id, ply_count,
    last_move_at, completed_at, updated_at
  ) values (
    v_id,
    left(coalesce(p_game->>'roomCode', ''), 12),
    v_white,
    v_black,
    v_status,
    coalesce(p_game->'variant', '{}'::jsonb),
    p_game->>'initialFen',
    coalesce(p_game->'initialPieceIds', '{}'::jsonb),
    p_game->>'currentFen',
    coalesce(case when jsonb_typeof(p_game->'moves') = 'array' then p_game->'moves' else '[]'::jsonb end, '[]'::jsonb),
    coalesce(nullif(p_game->>'turn', ''), 'w'),
    coalesce(p_game->'clocks', '{}'::jsonb),
    coalesce(p_game->'metadata', '{}'::jsonb),
    p_game->>'result',
    p_game->>'termination',
    nullif(p_game->>'winnerId', '')::uuid,
    v_ply_count,
    v_last_move_at,
    case when v_status <> 'active' then now() else null end,
    now()
  )
  on conflict (id) do update set
    white_id = excluded.white_id,
    black_id = excluded.black_id,
    status = excluded.status,
    current_fen = excluded.current_fen,
    moves = excluded.moves,
    turn = excluded.turn,
    clocks = excluded.clocks,
    metadata = excluded.metadata,
    result = excluded.result,
    termination = excluded.termination,
    winner_id = excluded.winner_id,
    ply_count = excluded.ply_count,
    last_move_at = coalesce(excluded.last_move_at, public.online_games.last_move_at),
    completed_at = coalesce(excluded.completed_at, public.online_games.completed_at),
    version = public.online_games.version + 1,
    updated_at = now()
  where p_user_id in (public.online_games.white_id, coalesce(public.online_games.black_id, public.online_games.white_id))
    and (v_expected is null or public.online_games.version = v_expected)
  returning * into saved;
  if saved.id is null then
    if exists (select 1 from public.online_games where id = v_id) then
      raise exception 'That game changed on another device. Reload the game before saving.';
    end if;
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
    'winnerId', game.winner_id,
    'version', game.version,
    'plyCount', game.ply_count,
    'lastMoveAt', coalesce(game.last_move_at, game.updated_at),
    'createdAt', game.created_at,
    'updatedAt', game.updated_at,
    'completedAt', game.completed_at
  ) order by game.updated_at desc), '[]'::jsonb)
  from public.online_games as game
  join public.profiles as white on white.id = game.white_id
  left join public.profiles as black on black.id = game.black_id
  where game.white_id = p_user_id or game.black_id = p_user_id;
$$;

revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_save_online_game(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_load_online_games(uuid) from public, anon, authenticated;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_save_online_game(uuid, jsonb) to service_role;
grant execute on function public.openboard_load_online_games(uuid) to service_role;
