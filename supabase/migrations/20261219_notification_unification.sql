-- OpenBoard Chess notification unification and Realtime reconciliation (safe to run more than once).
-- Apply after 20261219_notification_hide_resolution.sql, or run supabase/schema.sql for a fresh project.
-- One authoritative notification source is used by both panels, My Games, and Realtime.
-- This migration preserves existing users, challenges, and games.

alter table public.notifications
  add column if not exists hidden_at timestamptz;
alter table public.notifications
  add column if not exists resolved_at timestamptz;

-- Expire overdue challenges first. Database time is authoritative.
update public.game_challenges
set status = 'expired', updated_at = now()
where status = 'pending' and expires_at <= now();

-- Resolve every notification tied to a terminal, expired, missing, or misrouted challenge.
update public.notifications as notification
set resolved_at = coalesce(notification.resolved_at, now())
where notification.resolved_at is null
  and notification.challenge_id is not null
  and not exists (
    select 1 from public.game_challenges as challenge
    where challenge.id = notification.challenge_id
      and challenge.status = 'pending'
      and challenge.expires_at > now()
  );

update public.notifications as notification
set resolved_at = coalesce(notification.resolved_at, now())
where notification.resolved_at is null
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

-- Keep at most one active incoming notification for each challenge.
with ranked as (
  select id, row_number() over (partition by challenge_id order by created_at) as duplicate_position
  from public.notifications
  where type = 'challenge_received' and resolved_at is null
)
update public.notifications
set resolved_at = now()
where id in (select id from ranked where duplicate_position > 1);

create index if not exists notifications_active
  on public.notifications (recipient_id, created_at desc)
  where hidden_at is null and resolved_at is null;
create unique index if not exists notifications_one_active_challenge_received
  on public.notifications (challenge_id)
  where type = 'challenge_received' and resolved_at is null;

alter table public.notifications
  drop constraint if exists notifications_challenge_reference_check;
alter table public.notifications
  add constraint notifications_challenge_reference_check
  check (type !~ '^challenge_' or challenge_id is not null) not valid;

-- Allow Realtime SELECT only for a signed-in user's own notification and challenge rows.
-- Browser users still cannot insert, update, or delete notification or challenge rows directly.
grant select on public.notifications to authenticated;
drop policy if exists "Users can read own notifications" on public.notifications;
create policy "Users can read own notifications"
  on public.notifications for select
  to authenticated
  using (recipient_id = auth.uid());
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
  return jsonb_build_object('status', v_status, 'gameId', v_game_id);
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

revoke all on function public.openboard_social_overview(uuid) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.openboard_social_overview(uuid) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
revoke all on function public.openboard_social_overview(uuid) from public, anon, authenticated;
revoke all on function public.openboard_respond_game_challenge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.openboard_create_notification(uuid, text, text, uuid, uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.openboard_list_notifications(uuid) from public, anon, authenticated;
revoke all on function public.openboard_mark_notifications_read(uuid, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.openboard_hide_notifications(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.openboard_resolve_challenge_notifications() from public, anon, authenticated;
grant execute on function public.openboard_social_overview(uuid) to service_role;
grant execute on function public.openboard_respond_game_challenge(uuid, uuid, boolean) to service_role;
grant execute on function public.openboard_create_notification(uuid, text, text, uuid, uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.openboard_list_notifications(uuid) to service_role;
grant execute on function public.openboard_mark_notifications_read(uuid, uuid[], boolean) to service_role;
grant execute on function public.openboard_hide_notifications(uuid, uuid[]) to service_role;

-- Realtime publication for notification reconciliation. FULL replica identity
-- lets Supabase check RLS for UPDATE/DELETE events on these tables.
alter table public.notifications replica identity full;
alter table public.game_challenges replica identity full;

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
