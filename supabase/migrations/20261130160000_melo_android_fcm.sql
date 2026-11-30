-- Additive native transport. Existing Web Push objects remain unchanged.
create table private.melo_fcm_devices (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 session_id uuid not null references auth.sessions(id) on delete cascade,
 token text not null unique check(char_length(token) between 20 and 4096),
 updated_at timestamptz not null default now()
);
create index melo_fcm_user on private.melo_fcm_devices(user_id);
create index melo_fcm_session on private.melo_fcm_devices(session_id);
create table private.melo_fcm_jobs (
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null references public.messages(id) on delete cascade,
 device_id uuid not null references private.melo_fcm_devices(id) on delete cascade,
 attempts integer not null default 0,
 next_attempt_at timestamptz not null default now(), claimed_at timestamptz,
 created_at timestamptz not null default now(), unique(message_id,device_id)
);
create index melo_fcm_ready on private.melo_fcm_jobs(next_attempt_at);
create index melo_fcm_device on private.melo_fcm_jobs(device_id);
alter table private.melo_fcm_devices enable row level security;
alter table private.melo_fcm_jobs enable row level security;
revoke all on private.melo_fcm_devices,private.melo_fcm_jobs from public,anon,authenticated;

create function public.melo_fcm_register(p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
begin
 if not private.melo_mfa_ok() or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now())) then raise exception 'Active verified session required' using errcode='42501'; end if;
 if p_token is null or char_length(p_token) not between 20 and 4096 or p_token !~ '^[A-Za-z0-9_:.-]+$' then raise exception 'Invalid FCM token'; end if;
 if (select count(*) from private.melo_fcm_devices where user_id=auth.uid())>=20 and not exists(select 1 from private.melo_fcm_devices where token=p_token and user_id=auth.uid()) then raise exception 'Device limit reached'; end if;
 -- Token possession is established on-device by FCM; don't allow takeover of an active binding.
 insert into private.melo_fcm_devices(user_id,session_id,token) values(auth.uid(),sid,p_token)
 on conflict(token) do update set session_id=excluded.session_id,updated_at=now()
 where private.melo_fcm_devices.user_id=excluded.user_id;
 if not found then raise exception 'Token already bound'; end if;
 return true;
end $$;
create function public.melo_fcm_unregister(p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from private.melo_fcm_devices where user_id=auth.uid() and token=p_token;
 return true;
end $$;
create function public.melo_fcm_registered(p_token text) returns boolean
language sql stable security definer set search_path='' as $$
 select private.melo_mfa_ok() and exists(select 1 from private.melo_fcm_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id where d.user_id=auth.uid() and d.session_id::text=auth.jwt()->>'session_id' and d.token=p_token and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function public.melo_fcm_register(text),public.melo_fcm_unregister(text),public.melo_fcm_registered(text) from public,anon,authenticated;
grant execute on function public.melo_fcm_register(text),public.melo_fcm_unregister(text),public.melo_fcm_registered(text) to authenticated;

create function private.melo_fcm_enqueue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into private.melo_fcm_jobs(message_id,device_id)
 select new.id,d.id from private.melo_fcm_devices d
 join public.conversation_members cm on cm.user_id=d.user_id and cm.conversation_id=new.conversation_id
 join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
 where d.user_id<>new.sender_id and (s.not_after is null or s.not_after>now())
 and not exists(select 1 from public.blocks b where (b.blocker_id=d.user_id and b.blocked_id=new.sender_id) or (b.blocker_id=new.sender_id and b.blocked_id=d.user_id))
 and not exists(select 1 from private.melo_bans b where b.user_id in(d.user_id,new.sender_id) and b.revoked_at is null and b.ends_at>now())
 on conflict do nothing;
 return new;
end $$;
revoke all on function private.melo_fcm_enqueue() from public,anon,authenticated;
create trigger melo_fcm_enqueue after insert on public.messages for each row execute function private.melo_fcm_enqueue();

create function public.melo_fcm_claim() returns table(job_id uuid,token text,conversation_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 -- Recheck authorization at dispatch, including revocations occurring after enqueue.
 delete from private.melo_fcm_jobs j where j.attempts>=5 or j.created_at<now()-interval '1 day' or not exists(
 select 1 from private.melo_fcm_devices d join public.messages m on m.id=j.message_id
 join public.conversation_members cm on cm.user_id=d.user_id and cm.conversation_id=m.conversation_id
 join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
 where d.id=j.device_id and d.user_id<>m.sender_id and m.deleted_at is null
 and (m.expires_at is null or m.expires_at>now()) and (s.not_after is null or s.not_after>now())
 and not exists(select 1 from public.blocks b where (b.blocker_id=d.user_id and b.blocked_id=m.sender_id) or (b.blocker_id=m.sender_id and b.blocked_id=d.user_id))
 and not exists(select 1 from private.melo_bans b where b.user_id in(d.user_id,m.sender_id) and b.revoked_at is null and b.ends_at>now()));
 return query with pending as (
 select j.id from private.melo_fcm_jobs j where j.next_attempt_at<=now() and (j.claimed_at is null or j.claimed_at<now()-interval '2 minutes') order by j.created_at limit 24 for update skip locked
 ), claimed as (
 update private.melo_fcm_jobs j set attempts=j.attempts+1,claimed_at=now() from pending p where j.id=p.id returning j.id,j.device_id,j.message_id
 ) select c.id,d.token,m.conversation_id from claimed c join private.melo_fcm_devices d on d.id=c.device_id join public.messages m on m.id=c.message_id;
end $$;
create function public.melo_fcm_finish(job uuid,outcome text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if outcome='expired' then delete from private.melo_fcm_devices d where d.id=(select j.device_id from private.melo_fcm_jobs j where j.id=job);
 elsif outcome in('sent','invalid') then delete from private.melo_fcm_jobs where id=job;
 else update private.melo_fcm_jobs set claimed_at=null,next_attempt_at=now()+make_interval(mins=>least(30,2*attempts)) where id=job;
 end if;
end $$;
revoke all on function public.melo_fcm_claim(),public.melo_fcm_finish(uuid,text) from public,anon,authenticated;
grant execute on function public.melo_fcm_claim(),public.melo_fcm_finish(uuid,text) to service_role;

create function private.melo_fcm_tick() returns void
language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 if not exists(select 1 from private.melo_fcm_jobs where next_attempt_at<=now() and (claimed_at is null or claimed_at<now()-interval '2 minutes')) then return; end if;
 select worker_key into secret from private.melo_push_config where singleton;
 perform net.http_post(url:='https://mzqpynvtlcotjfyjzamj.supabase.co/functions/v1/melo-fcm',headers=>jsonb_build_object('Content-Type','application/json','X-Melo-Worker-Key',secret),body:='{}'::jsonb,timeout_milliseconds:=30000);
end $$;
revoke all on function private.melo_fcm_tick() from public,anon,authenticated;
select cron.schedule('melo-fcm-dispatch','* * * * *','select private.melo_fcm_tick();');
