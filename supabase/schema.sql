create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  username_key text not null unique,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_data text check (
    avatar_data is null
    or (avatar_data like 'data:image/webp;base64,%' and char_length(avatar_data) <= 180000)
  ),
  online_elo integer not null default 1200 check (online_elo >= 100),
  online_games integer not null default 0 check (online_games >= 0),
  online_wins integer not null default 0 check (online_wins >= 0),
  online_draws integer not null default 0 check (online_draws >= 0),
  online_losses integer not null default 0 check (online_losses >= 0),
  online_chaos_elo integer not null default 1200 check (online_chaos_elo >= 100),
  online_chaos_games integer not null default 0 check (online_chaos_games >= 0),
  online_chaos_wins integer not null default 0 check (online_chaos_wins >= 0),
  online_chaos_draws integer not null default 0 check (online_chaos_draws >= 0),
  online_chaos_losses integer not null default 0 check (online_chaos_losses >= 0),
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);

alter table public.profiles
  add column if not exists country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  add column if not exists bio text not null default '' check (char_length(bio) <= 160),
  add column if not exists avatar_data text check (
    avatar_data is null
    or (avatar_data like 'data:image/webp;base64,%' and char_length(avatar_data) <= 180000)
  ),
  add column if not exists online_elo integer not null default 1200 check (online_elo >= 100),
  add column if not exists online_games integer not null default 0 check (online_games >= 0),
  add column if not exists online_wins integer not null default 0 check (online_wins >= 0),
  add column if not exists online_draws integer not null default 0 check (online_draws >= 0),
  add column if not exists online_losses integer not null default 0 check (online_losses >= 0),
  add column if not exists online_chaos_elo integer not null default 1200 check (online_chaos_elo >= 100),
  add column if not exists online_chaos_games integer not null default 0 check (online_chaos_games >= 0),
  add column if not exists online_chaos_wins integer not null default 0 check (online_chaos_wins >= 0),
  add column if not exists online_chaos_draws integer not null default 0 check (online_chaos_draws >= 0),
  add column if not exists online_chaos_losses integer not null default 0 check (online_chaos_losses >= 0);

alter table public.profiles alter column online_elo set default 1200;

update public.profiles
set online_elo = 1200
where online_games = 0 and online_elo = 1000;

alter table public.profiles enable row level security;

drop policy if exists "Usernames are visible to everyone" on public.profiles;
create policy "Usernames are visible to everyone"
  on public.profiles for select
  using (true);

grant select on public.profiles to anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_distinct_users check (sender_id <> recipient_id)
);

create unique index if not exists friend_requests_one_pending_direction
  on public.friend_requests (sender_id, recipient_id)
  where status = 'pending';

create table if not exists public.friendships (
  user_low uuid not null references public.profiles (id) on delete cascade,
  user_high uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_low, user_high),
  constraint friendships_ordered_users check (user_low < user_high)
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_distinct_users check (blocker_id <> blocked_id)
);

create table if not exists public.game_challenges (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  challenge_type text not null check (challenge_type in ('now', 'scheduled', 'rematch')),
  room_code text,
  scheduled_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint game_challenges_distinct_users check (sender_id <> recipient_id),
  constraint game_challenges_details check (
    (challenge_type in ('now', 'rematch') and room_code is not null and room_code ~ '^[A-Z0-9]{6}$' and scheduled_at is null)
    or (challenge_type = 'scheduled' and room_code is null and scheduled_at is not null)
  )
);

alter table public.game_challenges
  drop constraint if exists game_challenges_challenge_type_check;
alter table public.game_challenges
  add constraint game_challenges_challenge_type_check
  check (challenge_type in ('now', 'scheduled', 'rematch'));
alter table public.game_challenges
  drop constraint if exists game_challenges_details;
alter table public.game_challenges
  add constraint game_challenges_details check (
    (challenge_type in ('now', 'rematch') and room_code is not null and room_code ~ '^[A-Z0-9]{6}$' and scheduled_at is null)
    or (challenge_type = 'scheduled' and room_code is null and scheduled_at is not null)
  );

create unique index if not exists game_challenges_one_pending_direction
  on public.game_challenges (sender_id, recipient_id)
  where status = 'pending';
create index if not exists game_challenges_inbox
  on public.game_challenges (recipient_id, created_at desc);

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint direct_messages_distinct_users check (sender_id <> recipient_id)
);

create index if not exists direct_messages_conversation_order
  on public.direct_messages (sender_id, recipient_id, created_at desc);
create index if not exists direct_messages_unread
  on public.direct_messages (recipient_id, sender_id, created_at desc)
  where read_at is null;

create table if not exists public.online_game_history (
  id uuid primary key,
  room_code text not null,
  white_id uuid not null references public.profiles (id) on delete cascade,
  black_id uuid not null references public.profiles (id) on delete cascade,
  result text not null check (result in ('1-0', '0-1', '1/2-1/2')),
  termination text not null check (termination in ('checkmate', 'resignation', 'draw')),
  pgn text not null check (char_length(pgn) <= 100000),
  created_at timestamptz not null default now(),
  constraint online_game_history_distinct_players check (white_id <> black_id)
);

create index if not exists online_game_history_white_recent
  on public.online_game_history (white_id, created_at desc);
create index if not exists online_game_history_black_recent
  on public.online_game_history (black_id, created_at desc);

alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.direct_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.game_challenges enable row level security;
alter table public.online_game_history enable row level security;
revoke all on public.friend_requests, public.friendships, public.direct_messages, public.user_blocks, public.game_challenges, public.online_game_history from public, anon, authenticated;
grant select, insert, update, delete on public.friend_requests, public.friendships, public.direct_messages, public.user_blocks, public.game_challenges, public.online_game_history to service_role;
grant select on public.game_challenges to authenticated;
drop policy if exists "Users can read own challenges" on public.game_challenges;
create policy "Users can read own challenges"
  on public.game_challenges for select
  to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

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

create or replace function public.openboard_load_online_game_history(p_user_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', game.id,
    'createdAt', game.created_at,
    'opponentUsername', case when game.white_id = p_user_id then black.username else white.username end,
    'playerColor', case when game.white_id = p_user_id then 'w' else 'b' end,
    'result', game.result,
    'termination', game.termination,
    'pgn', game.pgn,
    'roomCode', game.room_code
  ) order by game.created_at desc), '[]'::jsonb)
  from (
    select *
    from public.online_game_history
    where white_id = p_user_id or black_id = p_user_id
    order by created_at desc
    limit 100
  ) as game
  join public.profiles as white on white.id = game.white_id
  join public.profiles as black on black.id = game.black_id
$$;

create or replace function public.openboard_send_friend_request(p_sender_id uuid, p_username_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient public.profiles%rowtype;
  existing_request public.friend_requests%rowtype;
  v_user_low uuid;
  v_user_high uuid;
begin
  select * into recipient from public.profiles where username_key = lower(p_username_key);
  if recipient.id is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  if recipient.id = p_sender_id then
    raise exception 'You cannot send a friend request to yourself.';
  end if;
  if exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_sender_id and block.blocked_id = recipient.id)
      or (block.blocker_id = recipient.id and block.blocked_id = p_sender_id)
  ) then
    raise exception 'This player cannot receive a friend request.';
  end if;
  v_user_low := least(p_sender_id, recipient.id);
  v_user_high := greatest(p_sender_id, recipient.id);
  perform pg_advisory_xact_lock(hashtextextended(v_user_low::text || ':' || v_user_high::text, 0));

  if exists (
    select 1
    from public.friendships as friendship
    where friendship.user_low = v_user_low
      and friendship.user_high = v_user_high
  ) then
    return jsonb_build_object('status', 'already_friends');
  end if;
  select * into existing_request
  from public.friend_requests
  where status = 'pending'
    and ((sender_id = p_sender_id and recipient_id = recipient.id)
      or (sender_id = recipient.id and recipient_id = p_sender_id))
  order by created_at desc
  limit 1;
  if existing_request.id is not null then
    return jsonb_build_object(
      'status', case when existing_request.sender_id = p_sender_id then 'pending' else 'incoming' end,
      'id', existing_request.id
    );
  end if;

  insert into public.friend_requests (sender_id, recipient_id)
  values (p_sender_id, recipient.id)
  returning * into existing_request;
  return jsonb_build_object('status', 'pending', 'id', existing_request.id);
end;
$$;

create or replace function public.openboard_respond_friend_request(
  p_user_id uuid,
  p_request_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.friend_requests%rowtype;
begin
  select * into request
  from public.friend_requests
  where id = p_request_id and recipient_id = p_user_id and status = 'pending'
  for update;
  if request.id is null then
    raise exception 'That friend request is no longer available.';
  end if;
  if exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_user_id and block.blocked_id = request.sender_id)
      or (block.blocker_id = request.sender_id and block.blocked_id = p_user_id)
  ) then
    raise exception 'That friend request is no longer available.';
  end if;

  if p_accept then
    insert into public.friendships (user_low, user_high)
    values (least(request.sender_id, request.recipient_id), greatest(request.sender_id, request.recipient_id))
    on conflict do nothing;
    update public.friend_requests
    set status = 'accepted', updated_at = now()
    where id = request.id;
  else
    update public.friend_requests
    set status = 'declined', updated_at = now()
    where id = request.id;
  end if;
  return jsonb_build_object('accepted', p_accept);
end;
$$;

create or replace function public.openboard_send_direct_message(
  p_sender_id uuid,
  p_recipient_username_key text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient public.profiles%rowtype;
  inserted_message public.direct_messages%rowtype;
begin
  select * into recipient
  from public.profiles
  where username_key = lower(p_recipient_username_key);
  if recipient.id is null then
    raise exception 'No player was found with that username.';
  end if;
  if recipient.id = p_sender_id then
    raise exception 'You cannot message yourself.';
  end if;
  if exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_sender_id and block.blocked_id = recipient.id)
      or (block.blocker_id = recipient.id and block.blocked_id = p_sender_id)
  ) then
    raise exception 'You cannot message this player.';
  end if;
  if not exists (
    select 1 from public.friendships as friendship
    where friendship.user_low = least(p_sender_id, recipient.id)
      and friendship.user_high = greatest(p_sender_id, recipient.id)
  ) then
    raise exception 'You can message players after you are friends.';
  end if;
  insert into public.direct_messages (sender_id, recipient_id, body)
  values (p_sender_id, recipient.id, p_body)
  returning * into inserted_message;
  return jsonb_build_object(
    'id', inserted_message.id,
    'senderId', inserted_message.sender_id,
    'recipientId', inserted_message.recipient_id,
    'body', inserted_message.body,
    'createdAt', inserted_message.created_at,
    'readAt', inserted_message.read_at
  );
end;
$$;

create or replace function public.openboard_load_direct_messages(p_user_id uuid, p_peer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  messages jsonb;
begin
  if p_user_id = p_peer_id or not exists (
    select 1 from public.friendships as friendship
    where friendship.user_low = least(p_user_id, p_peer_id)
      and friendship.user_high = greatest(p_user_id, p_peer_id)
  ) or exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_user_id and block.blocked_id = p_peer_id)
      or (block.blocker_id = p_peer_id and block.blocked_id = p_user_id)
  ) then
    raise exception 'You can message players after you are friends.';
  end if;
  if exists (
    select 1 from public.user_blocks as block
    where (block.blocker_id = p_user_id and block.blocked_id = p_peer_id)
      or (block.blocker_id = p_peer_id and block.blocked_id = p_user_id)
  ) then
    raise exception 'You cannot message this player.';
  end if;

  update public.direct_messages
  set read_at = now()
  where sender_id = p_peer_id and recipient_id = p_user_id and read_at is null;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', message.id,
    'senderId', message.sender_id,
    'recipientId', message.recipient_id,
    'body', message.body,
    'createdAt', message.created_at,
    'readAt', message.read_at
  ) order by message.created_at), '[]'::jsonb)
  into messages
  from (
    select *
    from public.direct_messages
    where (sender_id = p_user_id and recipient_id = p_peer_id)
      or (sender_id = p_peer_id and recipient_id = p_user_id)
    order by created_at desc
    limit 100
  ) as message;
  return messages;
end;
$$;

revoke all on function public.openboard_social_overview(uuid) from public, anon, authenticated;
revoke all on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_close_rematch_challenge(uuid, uuid) from public, anon, authenticated;
revoke all on function public.openboard_load_online_game_history(uuid) from public, anon, authenticated;
revoke all on function public.openboard_send_friend_request(uuid, text) from public, anon, authenticated;
revoke all on function public.openboard_respond_friend_request(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_send_direct_message(uuid, text, text) from public, anon, authenticated;
revoke all on function public.openboard_load_direct_messages(uuid, uuid) from public, anon, authenticated;
grant execute on function public.openboard_social_overview(uuid) to service_role;
grant execute on function public.openboard_create_game_challenge(uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_close_rematch_challenge(uuid, uuid) to service_role;
grant execute on function public.openboard_load_online_game_history(uuid) to service_role;
grant execute on function public.openboard_send_friend_request(uuid, text) to service_role;
grant execute on function public.openboard_respond_friend_request(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_send_direct_message(uuid, text, text) to service_role;
grant execute on function public.openboard_load_direct_messages(uuid, uuid) to service_role;

create or replace function public.openboard_set_profile_country(p_user_id uuid, p_country_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_country_code text;
begin
  if p_country_code is null or p_country_code !~ '^[A-Za-z]{2}$' then
    raise exception 'Choose a valid two-letter country code.';
  end if;

  update public.profiles
  set country_code = upper(p_country_code)
  where id = p_user_id
  returning country_code into updated_country_code;

  if updated_country_code is null then
    raise exception 'Your player profile could not be found.';
  end if;

  return jsonb_build_object('countryCode', updated_country_code);
end;
$$;

revoke all on function public.openboard_set_profile_country(uuid, text) from public, anon, authenticated;
grant execute on function public.openboard_set_profile_country(uuid, text) to service_role;

create or replace function public.openboard_update_profile(
  p_user_id uuid,
  p_country_code text,
  p_bio text,
  p_avatar_data text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_profile public.profiles%rowtype;
begin
  if p_country_code is not null and p_country_code !~ '^[A-Za-z]{2}$' then
    raise exception 'Choose a valid two-letter country code.';
  end if;
  if p_bio is not null and char_length(p_bio) > 160 then
    raise exception 'Your bio must be 160 characters or fewer.';
  end if;
  if p_avatar_data is not null and p_avatar_data <> ''
    and (p_avatar_data not like 'data:image/webp;base64,%' or char_length(p_avatar_data) > 180000) then
    raise exception 'Choose a valid profile image.';
  end if;

  update public.profiles
  set country_code = coalesce(upper(p_country_code), country_code),
      bio = coalesce(p_bio, bio),
      avatar_data = case
        when p_avatar_data = '' then null
        else coalesce(p_avatar_data, avatar_data)
      end
  where id = p_user_id
  returning * into updated_profile;

  if updated_profile.id is null then
    raise exception 'Your player profile could not be found.';
  end if;

  return jsonb_build_object(
    'id', updated_profile.id,
    'username', updated_profile.username,
    'countryCode', updated_profile.country_code,
    'bio', updated_profile.bio,
    'avatarData', updated_profile.avatar_data
  );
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

revoke all on function public.openboard_update_profile(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.openboard_block_user(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.openboard_update_profile(uuid, text, text, text) to service_role;
grant execute on function public.openboard_block_user(uuid, text, boolean) to service_role;

drop function if exists public.settle_openboard_rated_game(uuid, uuid, numeric);
drop function if exists public.settle_openboard_rated_game(uuid, uuid, numeric, uuid, text, text, text);
create or replace function public.settle_openboard_rated_game(
  p_white_id uuid,
  p_black_id uuid,
  p_white_score numeric,
  p_game_id uuid,
  p_room_code text,
  p_pgn text,
  p_termination text,
  p_chaos boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  white_rating integer;
  black_rating integer;
  white_expected numeric;
  black_expected numeric;
  new_white_rating integer;
  new_black_rating integer;
  chaos_white_rating integer;
  chaos_black_rating integer;
  white_chaos_expected numeric;
  black_chaos_expected numeric;
  new_white_chaos_rating integer;
  new_black_chaos_rating integer;
  white_result text;
  black_result text;
  inserted_game_id uuid;
begin
  if p_white_id is null or p_black_id is null or p_white_id = p_black_id
    or p_white_score is null or p_white_score not in (0, 0.5, 1)
    or p_game_id is null
    or p_room_code is null or p_room_code !~ '^[A-Z0-9]{6}$'
    or p_pgn is null or char_length(p_pgn) > 100000
    or p_termination is null or p_termination not in ('checkmate', 'resignation', 'draw')
    or p_chaos is null then
    raise exception 'invalid_rated_game';
  end if;

  insert into public.online_game_history (id, room_code, white_id, black_id, result, termination, pgn)
  values (
    p_game_id,
    p_room_code,
    p_white_id,
    p_black_id,
    case when p_white_score = 1 then '1-0'
      when p_white_score = 0 then '0-1' else '1/2-1/2' end,
    p_termination,
    p_pgn
  )
  on conflict (id) do nothing
  returning id into inserted_game_id;
  if inserted_game_id is null then
    return jsonb_build_object('duplicate', true);
  end if;

  perform id
  from public.profiles
  where id in (p_white_id, p_black_id)
  order by id
  for update;

  select online_elo into white_rating from public.profiles where id = p_white_id;
  select online_elo into black_rating from public.profiles where id = p_black_id;
  if white_rating is null or black_rating is null then
    raise exception 'rated_player_profile_missing';
  end if;

  white_expected := 1 / (1 + power(10::numeric, (black_rating - white_rating)::numeric / 400));
  black_expected := 1 - white_expected;
  new_white_rating := greatest(100, round(white_rating + 32 * (p_white_score - white_expected))::integer);
  new_black_rating := greatest(100, round(black_rating + 32 * ((1 - p_white_score) - black_expected))::integer);
  white_result := case when p_white_score = 1 then 'win' when p_white_score = 0 then 'loss' else 'draw' end;
  black_result := case when p_white_score = 0 then 'win' when p_white_score = 1 then 'loss' else 'draw' end;

  if p_chaos then
    select online_chaos_elo into chaos_white_rating from public.profiles where id = p_white_id;
    select online_chaos_elo into chaos_black_rating from public.profiles where id = p_black_id;
    if chaos_white_rating is null or chaos_black_rating is null then
      raise exception 'rated_player_profile_missing';
    end if;
    white_chaos_expected := 1 / (1 + power(10::numeric, (chaos_black_rating - chaos_white_rating)::numeric / 400));
    black_chaos_expected := 1 - white_chaos_expected;
    new_white_chaos_rating := greatest(100, round(chaos_white_rating + 32 * (p_white_score - white_chaos_expected))::integer);
    new_black_chaos_rating := greatest(100, round(chaos_black_rating + 32 * ((1 - p_white_score) - black_chaos_expected))::integer);

    update public.profiles
    set online_elo = new_white_rating,
        online_games = online_games + 1,
        online_wins = online_wins + case when white_result = 'win' then 1 else 0 end,
        online_draws = online_draws + case when white_result = 'draw' then 1 else 0 end,
        online_losses = online_losses + case when white_result = 'loss' then 1 else 0 end,
        online_chaos_elo = new_white_chaos_rating,
        online_chaos_games = online_chaos_games + 1,
        online_chaos_wins = online_chaos_wins + case when white_result = 'win' then 1 else 0 end,
        online_chaos_draws = online_chaos_draws + case when white_result = 'draw' then 1 else 0 end,
        online_chaos_losses = online_chaos_losses + case when white_result = 'loss' then 1 else 0 end
    where id = p_white_id;

    update public.profiles
    set online_elo = new_black_rating,
        online_games = online_games + 1,
        online_wins = online_wins + case when black_result = 'win' then 1 else 0 end,
        online_draws = online_draws + case when black_result = 'draw' then 1 else 0 end,
        online_losses = online_losses + case when black_result = 'loss' then 1 else 0 end,
        online_chaos_elo = new_black_chaos_rating,
        online_chaos_games = online_chaos_games + 1,
        online_chaos_wins = online_chaos_wins + case when black_result = 'win' then 1 else 0 end,
        online_chaos_draws = online_chaos_draws + case when black_result = 'draw' then 1 else 0 end,
        online_chaos_losses = online_chaos_losses + case when black_result = 'loss' then 1 else 0 end
    where id = p_black_id;
  else
    update public.profiles
    set online_elo = new_white_rating,
        online_games = online_games + 1,
        online_wins = online_wins + case when white_result = 'win' then 1 else 0 end,
        online_draws = online_draws + case when white_result = 'draw' then 1 else 0 end,
        online_losses = online_losses + case when white_result = 'loss' then 1 else 0 end
    where id = p_white_id;

    update public.profiles
    set online_elo = new_black_rating,
        online_games = online_games + 1,
        online_wins = online_wins + case when black_result = 'win' then 1 else 0 end,
        online_draws = online_draws + case when black_result = 'draw' then 1 else 0 end,
        online_losses = online_losses + case when black_result = 'loss' then 1 else 0 end
    where id = p_black_id;
  end if;

  return jsonb_build_object(
    'white', (select jsonb_build_object('username', username, 'online_elo', online_elo, 'online_games', online_games, 'online_wins', online_wins, 'online_draws', online_draws, 'online_losses', online_losses, 'online_chaos_elo', online_chaos_elo, 'online_chaos_games', online_chaos_games, 'online_chaos_wins', online_chaos_wins, 'online_chaos_draws', online_chaos_draws, 'online_chaos_losses', online_chaos_losses) from public.profiles where id = p_white_id),
    'black', (select jsonb_build_object('username', username, 'online_elo', online_elo, 'online_games', online_games, 'online_wins', online_wins, 'online_draws', online_draws, 'online_losses', online_losses, 'online_chaos_elo', online_chaos_elo, 'online_chaos_games', online_chaos_games, 'online_chaos_wins', online_chaos_wins, 'online_chaos_draws', online_chaos_draws, 'online_chaos_losses', online_chaos_losses) from public.profiles where id = p_black_id)
  );
end;
$$;

revoke all on function public.settle_openboard_rated_game(uuid, uuid, numeric, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.settle_openboard_rated_game(uuid, uuid, numeric, uuid, text, text, text, boolean) to service_role;

create or replace function public.claim_openboard_username()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text := new.raw_user_meta_data ->> 'username';
  requested_country_code text := new.raw_user_meta_data ->> 'country_code';
begin
  if exists (select 1 from public.profiles where id = new.id) then
    return new;
  end if;

  if requested_username is null
    or requested_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'username_invalid';
  end if;

  insert into public.profiles (id, username, username_key, country_code)
  values (
    new.id,
    requested_username,
    lower(requested_username),
    case when requested_country_code ~ '^[A-Za-z]{2}$' then upper(requested_country_code) else null end
  );

  return new;
exception
  when unique_violation then
    raise exception 'username_taken';
end;
$$;

drop trigger if exists on_openboard_user_created on auth.users;
create trigger on_openboard_user_created
  after insert on auth.users
  for each row execute procedure public.claim_openboard_username();

drop trigger if exists on_openboard_user_verified on auth.users;

insert into public.profiles (id, username, username_key, country_code)
select
  users.id,
  users.raw_user_meta_data ->> 'username',
  lower(users.raw_user_meta_data ->> 'username'),
  case
    when users.raw_user_meta_data ->> 'country_code' ~ '^[A-Za-z]{2}$'
      then upper(users.raw_user_meta_data ->> 'country_code')
    else null
  end
from auth.users as users
where users.raw_user_meta_data ->> 'username' ~ '^[A-Za-z0-9_]{3,20}$'
  and not exists (
    select 1 from public.profiles where profiles.id = users.id
  )
order by users.created_at, users.id
on conflict do nothing;

update public.profiles as profile
set country_code = upper(users.raw_user_meta_data ->> 'country_code')
from auth.users as users
where profile.id = users.id
  and profile.country_code is null
  and users.raw_user_meta_data ->> 'country_code' ~ '^[A-Za-z]{2}$';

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
  ply_count integer not null default 0,
  last_move_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint online_games_distinct_players check (black_id is null or white_id <> black_id)
);

alter table public.online_games add column if not exists ply_count integer not null default 0;
alter table public.online_games add column if not exists last_move_at timestamptz;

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
  hidden_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_idempotent_event unique (recipient_id, event_key)
);

create index if not exists notifications_recipient_recent
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread
  on public.notifications (recipient_id, created_at desc) where read_at is null;
create index if not exists notifications_active
  on public.notifications (recipient_id, created_at desc) where hidden_at is null and resolved_at is null;
create unique index if not exists notifications_one_active_challenge_received
  on public.notifications (challenge_id) where type = 'challenge_received' and resolved_at is null;
create unique index if not exists game_challenges_one_game
  on public.game_challenges (game_id) where game_id is not null;

alter table public.notifications
  drop constraint if exists notifications_challenge_reference_check;
alter table public.notifications
  add constraint notifications_challenge_reference_check
  check (type !~ '^challenge_' or challenge_id is not null) not valid;

alter table public.online_games enable row level security;
alter table public.notifications enable row level security;
alter table public.notifications replica identity full;
alter table public.game_challenges replica identity full;
revoke all on public.online_games, public.notifications from public, anon, authenticated;
grant select, insert, update, delete on public.online_games, public.notifications to service_role;
grant select on public.notifications to authenticated;
drop policy if exists "Users can read own notifications" on public.notifications;
create policy "Users can read own notifications"
  on public.notifications for select
  to authenticated
  using (recipient_id = auth.uid());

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
  linked_challenge public.game_challenges%rowtype;
begin
  if p_type ~ '^challenge_' then
    if p_challenge_id is null then
      return jsonb_build_object('id', null::uuid, 'rejected', true, 'reason', 'missing_challenge');
    end if;
    select * into linked_challenge from public.game_challenges where id = p_challenge_id;
    if linked_challenge.id is null then
      return jsonb_build_object('id', null::uuid, 'rejected', true, 'reason', 'missing_challenge');
    end if;
    if p_type = 'challenge_received' then
      if p_recipient_id <> linked_challenge.recipient_id
        or linked_challenge.status <> 'pending'
        or linked_challenge.expires_at <= now() then
        return jsonb_build_object('id', null::uuid, 'rejected', true, 'reason', 'inactive_challenge');
      end if;
    elsif p_type in ('challenge_accepted', 'challenge_denied', 'challenge_cancelled', 'challenge_expired') then
      if p_recipient_id <> linked_challenge.sender_id then
        return jsonb_build_object('id', null::uuid, 'rejected', true, 'reason', 'wrong_recipient');
      end if;
    else
      return jsonb_build_object('id', null::uuid, 'rejected', true, 'reason', 'unknown_challenge_type');
    end if;
  end if;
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
        and (challenge.status <> 'pending' or challenge.expires_at <= now())
    );
  update public.notifications as notification
  set resolved_at = now()
  where notification.resolved_at is null
    and notification.recipient_id = p_user_id
    and notification.type ~ '^challenge_'
    and (
      notification.challenge_id is null
      or not exists (
        select 1 from public.game_challenges as challenge
        where challenge.id = notification.challenge_id
          and challenge.status = 'pending'
          and challenge.expires_at > now()
          and (
            (notification.type = 'challenge_received' and challenge.recipient_id = notification.recipient_id)
            or (notification.type <> 'challenge_received' and challenge.sender_id = notification.recipient_id)
          )
      )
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
      (notification.type !~ '^challenge_' and notification.challenge_id is null)
      or (
        notification.type = 'challenge_received'
        and exists (
          select 1 from public.game_challenges as challenge
          where challenge.id = notification.challenge_id
            and challenge.status = 'pending'
            and challenge.expires_at > now()
            and challenge.recipient_id = notification.recipient_id
        )
      )
      or (
        notification.type !~ '^challenge_' and notification.challenge_id is not null
        and exists (
          select 1 from public.game_challenges as challenge
          where challenge.id = notification.challenge_id
            and challenge.status = 'pending'
            and challenge.expires_at > now()
            and (challenge.sender_id = notification.recipient_id or challenge.recipient_id = notification.recipient_id)
        )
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
revoke all on function public.openboard_hide_notifications(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.openboard_resolve_challenge_notifications() from public, anon, authenticated;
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
grant execute on function public.openboard_hide_notifications(uuid, uuid[]) to service_role;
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
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_challenges'
    ) then
    alter publication supabase_realtime add table public.game_challenges;
  end if;
end
$$;
