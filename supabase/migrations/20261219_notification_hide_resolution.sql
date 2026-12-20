-- OpenBoard Chess notification Hide and resolution migration (safe to run more than once).
-- Apply after 20261219_openboard_social_hub.sql, or run supabase/schema.sql for a fresh project.
-- Adds independent read, hidden, and resolved states. Hiding never changes a challenge.
-- Cancelling, accepting, denying, expiring, blocking, or closing a challenge resolves its linked notification.

alter table public.notifications
  add column if not exists hidden_at timestamptz;
alter table public.notifications
  add column if not exists resolved_at timestamptz;

create index if not exists notifications_active
  on public.notifications (recipient_id, created_at desc)
  where hidden_at is null and resolved_at is null;

alter table public.notifications replica identity full;
alter table public.game_challenges replica identity full;

-- Mark old pending challenges as expired and resolve notifications for every
-- challenge that is already accepted, declined, cancelled, or expired.
update public.game_challenges
set status = 'expired', updated_at = now()
where status = 'pending' and expires_at <= now();

update public.notifications as notification
set resolved_at = coalesce(notification.resolved_at, now())
where notification.challenge_id is not null
  and exists (
    select 1 from public.game_challenges as challenge
    where challenge.id = notification.challenge_id
      and challenge.status <> 'pending'
  );

create or replace function public.openboard_social_overview(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  overview jsonb;
begin
  update public.game_challenges
  set status = 'expired', updated_at = now()
  where status = 'pending' and expires_at <= now();
  update public.notifications as notification
  set resolved_at = now()
  where notification.resolved_at is null
    and notification.challenge_id is not null
    and exists (
      select 1 from public.game_challenges as challenge
      where challenge.id = notification.challenge_id
        and challenge.status <> 'pending'
    );
  select jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', peer.id,
          'username', peer.username,
          'countryCode', peer.country_code,
          'bio', peer.bio,
          'avatarData', peer.avatar_data,
          'lastMessage', latest.body,
          'lastMessageAt', latest.created_at,
          'lastMessageFromMe', latest.sender_id = p_user_id,
          'unreadCount', coalesce(unread.count, 0)
        )
        order by coalesce(latest.created_at, friendship.created_at) desc
      )
      from public.friendships as friendship
      join public.profiles as peer
        on peer.id = case when friendship.user_low = p_user_id
          then friendship.user_high else friendship.user_low end
      left join lateral (
        select message.body, message.created_at, message.sender_id
        from public.direct_messages as message
        where (message.sender_id = p_user_id and message.recipient_id = peer.id)
          or (message.sender_id = peer.id and message.recipient_id = p_user_id)
        order by message.created_at desc
        limit 1
      ) as latest on true
      left join lateral (
        select count(*) as count
        from public.direct_messages as message
        where message.sender_id = peer.id
          and message.recipient_id = p_user_id
          and message.read_at is null
      ) as unread on true
      where p_user_id in (friendship.user_low, friendship.user_high)
        and not exists (
          select 1 from public.user_blocks as block
          where (block.blocker_id = p_user_id and block.blocked_id = peer.id)
            or (block.blocker_id = peer.id and block.blocked_id = p_user_id)
        )
    ), '[]'::jsonb),
    'incomingRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', request.id,
        'username', sender.username,
        'countryCode', sender.country_code,
        'avatarData', sender.avatar_data,
        'createdAt', request.created_at
      ) order by request.created_at desc)
      from public.friend_requests as request
      join public.profiles as sender on sender.id = request.sender_id
      where request.recipient_id = p_user_id and request.status = 'pending'
        and not exists (
          select 1 from public.user_blocks as block
          where (block.blocker_id = p_user_id and block.blocked_id = sender.id)
            or (block.blocker_id = sender.id and block.blocked_id = p_user_id)
        )
    ), '[]'::jsonb),
    'outgoingRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', request.id,
        'username', recipient.username,
        'countryCode', recipient.country_code,
        'avatarData', recipient.avatar_data,
        'createdAt', request.created_at
      ) order by request.created_at desc)
      from public.friend_requests as request
      join public.profiles as recipient on recipient.id = request.recipient_id
      where request.sender_id = p_user_id and request.status = 'pending'
        and not exists (
          select 1 from public.user_blocks as block
          where (block.blocker_id = p_user_id and block.blocked_id = recipient.id)
            or (block.blocker_id = recipient.id and block.blocked_id = p_user_id)
        )
    ), '[]'::jsonb),
    'blockedUsers', coalesce((
      select jsonb_agg(jsonb_build_object('id', blocked.id, 'username', blocked.username))
      from public.user_blocks as block
      join public.profiles as blocked on blocked.id = block.blocked_id
      where block.blocker_id = p_user_id
    ), '[]'::jsonb),
    'blockedBy', coalesce((
      select jsonb_agg(block.blocker_id)
      from public.user_blocks as block
      where block.blocked_id = p_user_id
    ), '[]'::jsonb),
    'challengeNotifications', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', challenge.id,
        'senderId', challenge.sender_id,
        'senderUsername', sender.username,
        'senderCountryCode', sender.country_code,
        'senderAvatarData', sender.avatar_data,
        'recipientId', challenge.recipient_id,
        'recipientUsername', recipient.username,
        'recipientCountryCode', recipient.country_code,
        'recipientAvatarData', recipient.avatar_data,
        'challengeType', challenge.challenge_type,
        'roomCode', challenge.room_code,
        'scheduledAt', challenge.scheduled_at,
        'status', challenge.status,
        'createdAt', challenge.created_at,
        'updatedAt', challenge.updated_at,
        'expiresAt', challenge.expires_at,
        'metadata', challenge.metadata,
        'gameId', challenge.game_id,
        'isIncoming', challenge.recipient_id = p_user_id
      ) order by challenge.created_at desc)
      from public.game_challenges as challenge
      join public.profiles as sender on sender.id = challenge.sender_id
      join public.profiles as recipient on recipient.id = challenge.recipient_id
      where (challenge.sender_id = p_user_id or challenge.recipient_id = p_user_id)
        and (
          (challenge.status = 'pending' and challenge.expires_at > now())
          or (challenge.status <> 'pending' and challenge.updated_at >= now() - interval '30 days')
        )
    ), '[]'::jsonb)
  ) into overview;
  return overview;
end;
$$;

create or replace function public.openboard_list_notifications(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_notifications jsonb;
begin
  update public.game_challenges
  set status = 'expired', updated_at = now()
  where status = 'pending' and expires_at <= now();
  update public.notifications as notification
  set resolved_at = now()
  where notification.resolved_at is null
    and notification.challenge_id is not null
    and exists (
      select 1 from public.game_challenges as challenge
      where challenge.id = notification.challenge_id
        and challenge.status <> 'pending'
    );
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
    'hidden', false,
    'resolved', false,
    'createdAt', notification.created_at
  ) order by notification.created_at desc), '[]'::jsonb)
  into active_notifications
  from public.notifications as notification
  left join public.profiles as sender on sender.id = notification.sender_id
  where notification.recipient_id = p_user_id
    and notification.created_at >= now() - interval '30 days'
    and notification.hidden_at is null
    and notification.resolved_at is null
    and (
      notification.challenge_id is null
      or exists (
        select 1 from public.game_challenges as challenge
        where challenge.id = notification.challenge_id and challenge.status = 'pending'
      )
    );
  return active_notifications;
end;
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
    and hidden_at is null
    and resolved_at is null
    and (p_all = true or id = any(coalesce(p_notification_ids, array[]::uuid[])));
  get diagnostics marked = row_count;
  return jsonb_build_object('marked', marked);
end;
$$;

create or replace function public.openboard_hide_notifications(
  p_user_id uuid,
  p_notification_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  hidden integer;
begin
  update public.notifications
  set hidden_at = coalesce(hidden_at, now()),
      read_at = coalesce(read_at, now())
  where recipient_id = p_user_id
    and id = any(coalesce(p_notification_ids, array[]::uuid[]))
    and resolved_at is null;
  get diagnostics hidden = row_count;
  return jsonb_build_object('hidden', hidden);
end;
$$;

create or replace function public.openboard_create_game_challenge(
  p_sender_id uuid,
  p_username_key text,
  p_challenge_type text,
  p_room_code text,
  p_scheduled_at timestamptz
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
    sender_id, recipient_id, challenge_type, room_code, scheduled_at, expires_at
  )
  values (
    p_sender_id, recipient.id, p_challenge_type, p_room_code, p_scheduled_at, v_expires_at
  )
  returning * into inserted_challenge;
  return jsonb_build_object('status', 'sent', 'id', inserted_challenge.id);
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
  update public.game_challenges
  set status = v_status, updated_at = now()
  where id = challenge.id;
  update public.notifications
  set resolved_at = now()
  where challenge_id = challenge.id and resolved_at is null;
  return jsonb_build_object('status', v_status);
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
  update public.notifications
  set resolved_at = now()
  where challenge_id = challenge.id and resolved_at is null;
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

create or replace function public.openboard_close_rematch_challenge(
  p_user_id uuid,
  p_challenge_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  closed_id uuid;
begin
  update public.game_challenges
  set status = 'expired', updated_at = now()
  where id = p_challenge_id
    and challenge_type = 'rematch'
    and status = 'pending'
    and (sender_id = p_user_id or recipient_id = p_user_id)
  returning id into closed_id;
  if closed_id is null then
    raise exception 'That rematch notification is no longer active.';
  end if;
  update public.notifications
  set resolved_at = now()
  where challenge_id = closed_id and resolved_at is null;
  return jsonb_build_object('status', 'expired');
end;
$$;

create or replace function public.openboard_block_user(
  p_user_id uuid,
  p_target_username_key text,
  p_block boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.profiles%rowtype;
begin
  select * into target from public.profiles where username_key = lower(p_target_username_key);
  if target.id is null or target.id = p_user_id then
    raise exception 'No other player was found with that username.';
  end if;

  if p_block then
    insert into public.user_blocks (blocker_id, blocked_id)
    values (p_user_id, target.id)
    on conflict do nothing;
    delete from public.friendships
    where user_low = least(p_user_id, target.id) and user_high = greatest(p_user_id, target.id);
    delete from public.friend_requests
    where (sender_id = p_user_id and recipient_id = target.id)
      or (sender_id = target.id and recipient_id = p_user_id);
    with expired as (
      update public.game_challenges
      set status = 'expired', updated_at = now()
      where status = 'pending'
        and ((sender_id = p_user_id and recipient_id = target.id)
          or (sender_id = target.id and recipient_id = p_user_id))
      returning id
    )
    update public.notifications
    set resolved_at = now()
    where challenge_id in (select id from expired) and resolved_at is null;
  else
    delete from public.user_blocks where blocker_id = p_user_id and blocked_id = target.id;
  end if;

  return jsonb_build_object('blocked', p_block);
end;
$$;

revoke all on function public.openboard_social_overview(uuid) from public, anon, authenticated;
revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_close_rematch_challenge(uuid, uuid) from public, anon, authenticated;
grant execute on function public.openboard_social_overview(uuid) to service_role;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_close_rematch_challenge(uuid, uuid) to service_role;
revoke all on function public.openboard_block_user(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.openboard_block_user(uuid, text, boolean) to service_role;
revoke all on function public.openboard_social_overview(uuid) from public, anon, authenticated;
revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_cancel_game_challenge(uuid, uuid) from public, anon, authenticated;
revoke all on function public.openboard_close_rematch_challenge(uuid, uuid) from public, anon, authenticated;
revoke all on function public.openboard_block_user(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.openboard_list_notifications(uuid) from public, anon, authenticated;
revoke all on function public.openboard_mark_notifications_read(uuid, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.openboard_hide_notifications(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.openboard_social_overview(uuid) to service_role;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_cancel_game_challenge(uuid, uuid) to service_role;
grant execute on function public.openboard_close_rematch_challenge(uuid, uuid) to service_role;
grant execute on function public.openboard_block_user(uuid, text, boolean) to service_role;
grant execute on function public.openboard_list_notifications(uuid) to service_role;
grant execute on function public.openboard_mark_notifications_read(uuid, uuid[], boolean) to service_role;
grant execute on function public.openboard_hide_notifications(uuid, uuid[]) to service_role;
