-- Additive social records. Only the authenticated RPC exposes curated data.
begin;
create schema traction_social;
revoke all on schema traction_social from public, anon, authenticated;
create table traction_social.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text not null check (length(display_name) between 1 and 60)
);
create table traction_social.invites (
  id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users on delete cascade,
  claimant uuid references auth.users on delete cascade, code_hash text not null unique,
  status text not null default 'open' check(status in ('open','pending','accepted','declined','canceled')),
  created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
  check(owner is distinct from claimant)
);
create table traction_social.friends (
  a uuid references auth.users on delete cascade, b uuid references auth.users on delete cascade,
  primary key(a,b), check(a<b)
);
create table traction_social.blocks (
  owner uuid references auth.users on delete cascade, target uuid references auth.users on delete cascade,
  primary key(owner,target), check(owner<>target)
);
create table traction_social.attempts (
  owner uuid references auth.users on delete cascade, bucket timestamptz, attempts integer not null,
  primary key(owner,bucket)
);
create table traction_social.groups (
  id uuid primary key, host uuid not null references auth.users on delete cascade,
  title text not null check(length(title) between 1 and 80), plan jsonb not null default '[]',
  revision integer not null default 1, closed boolean not null default false, created_at timestamptz not null default now()
);
create unique index one_open_host on traction_social.groups(host) where not closed;
create table traction_social.members (
  group_id uuid references traction_social.groups on delete cascade, user_id uuid references auth.users on delete cascade,
  status text not null check(status in ('invited','accepted','training','finished','left','declined')),
  session_id uuid not null unique default gen_random_uuid(), started_at timestamptz,
  share_progress boolean not null default false, share_relative boolean not null default false,
  progress_count integer, relative text, progress_revision integer, revision integer not null default 1,
  protected_ids jsonb not null default '[]', primary key(group_id,user_id)
);
create unique index one_training_group on traction_social.members(user_id) where status='training';
create table traction_social.proposals (
  id uuid primary key default gen_random_uuid(), group_id uuid not null references traction_social.groups on delete cascade,
  author uuid not null references auth.users on delete cascade, block jsonb not null
);
create table traction_social.cheers (
  group_id uuid references traction_social.groups on delete cascade, sender uuid references auth.users on delete cascade,
  target uuid references auth.users on delete cascade, primary key(group_id,sender,target), check(sender<>target)
);
do $$ declare t text; begin
  foreach t in array array['profiles','invites','friends','blocks','attempts','groups','members','proposals','cheers'] loop
    execute format('alter table traction_social.%I enable row level security',t);
    execute format('revoke all on traction_social.%I from public,anon,authenticated',t);
  end loop;
end $$;
create function traction_social.blocked(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from traction_social.blocks where (owner=a and target=b) or (owner=b and target=a));
$$;
create function traction_social.connected(x uuid,y uuid) returns boolean language sql stable set search_path='' as $$
  select not traction_social.blocked(x,y) and exists(select 1 from traction_social.friends where a=least(x,y) and b=greatest(x,y));
$$;
create function traction_social.label(u uuid) returns text language sql stable set search_path='' as $$
  select coalesce((select display_name from traction_social.profiles where user_id=u),'Training partner');
$$;
create function traction_social.validate_plan(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare b jsonb; e text; ids uuid[]:='{}'; exercises uuid[]:='{}'; result jsonb:='[]';
begin
  if p is null or jsonb_typeof(p)<>'array' or jsonb_array_length(p)>40 then raise exception 'Invalid group plan'; end if;
  for b in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(b)<>'object' or not (b ?& array['id','kind','exercises'])
      or jsonb_typeof(b->'exercises')<>'array' or b->>'kind' is null or b->>'id' is null or b->>'kind' not in ('singleExercise','exerciseOptions','circuit')
      or jsonb_array_length(b->'exercises') not between 1 and 8
      or (b->>'kind'='singleExercise' and jsonb_array_length(b->'exercises')<>1)
      or (b->>'id')::uuid=any(ids) then raise exception 'Invalid exercise block'; end if;
    ids:=array_append(ids,(b->>'id')::uuid);
    for e in select jsonb_array_elements_text(b->'exercises') loop
      if e::uuid=any(exercises) or not exists(select 1 from public.traction_master_exercises where id=e::uuid)
        then raise exception 'Choose unique exercises from the shared library'; end if;
      exercises:=array_append(exercises,e::uuid);
    end loop;
    result:=result||jsonb_build_array(jsonb_build_object('id',b->>'id','kind',b->>'kind','exercises',b->'exercises'));
  end loop;
  return result;
end $$;
create function traction_social.group_view(actor uuid,gid uuid) returns jsonb language plpgsql stable set search_path='' as $$
declare g traction_social.groups; me traction_social.members;
begin
  select * into g from traction_social.groups where id=gid;
  select * into me from traction_social.members where group_id=gid and user_id=actor;
  if me.user_id is null or me.status in ('left','declined') or traction_social.blocked(actor,g.host) then raise exception 'Group unavailable'; end if;
  return jsonb_build_object('id',g.id,'host',g.host,'title',g.title,'plan',g.plan,'revision',g.revision,'closed',g.closed,
    'me',jsonb_build_object('status',me.status,'sessionId',me.session_id,'startedAt',me.started_at,'revision',me.revision,
      'shareProgress',me.share_progress,'shareRelative',me.share_relative),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',traction_social.label(m.user_id),'status',m.status,
      'progress',case when me.status<>'invited' and m.share_progress and m.progress_revision=g.revision and m.status in ('training','finished') then m.progress_count end,
      'relative',case when me.status<>'invited' and m.share_relative and m.progress_revision=g.revision and m.status in ('training','finished') then m.relative end,
      'cheers',(select count(*) from traction_social.cheers c where c.group_id=gid and c.target=m.user_id and not traction_social.blocked(actor,c.sender))) order by m.user_id)
      from traction_social.members m where m.group_id=gid and not traction_social.blocked(actor,m.user_id)
      and (actor=g.host or m.user_id=actor or (me.status<>'invited' and m.status in ('accepted','training','finished','left')) or m.user_id=g.host)), '[]'),
    'proposals',case when actor=g.host then coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',traction_social.label(p.author),'block',p.block)) from traction_social.proposals p join traction_social.members m on m.group_id=p.group_id and m.user_id=p.author where p.group_id=gid and m.status in ('accepted','training') and not traction_social.blocked(actor,p.author)),'[]') else '[]'::jsonb end);
end $$;
create function traction_social.command(cmd text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
<<command>>
declare u uuid:=auth.uid(); v uuid; gid uuid; inv traction_social.invites; g traction_social.groups; me traction_social.members;
  code text; n integer; plan jsonb; b jsonb; proposal traction_social.proposals; action text; bucket timestamptz;
begin
  if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Sign in to use Friends'; end if;
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>40000 then raise exception 'Invalid request'; end if;
  -- Serialize this small pilot's social mutations, including cross-account blocks.
  perform pg_advisory_xact_lock(hashtextextended('traction-social',0));
  if cmd='list' then
    return jsonb_build_object('name', (select display_name from traction_social.profiles where user_id=u),
      'friends',coalesce((select jsonb_agg(jsonb_build_object('id',f.other,'name',traction_social.label(f.other))) from
        (select case when a=u then b else a end other from traction_social.friends where a=u or b=u) f where not traction_social.blocked(u,f.other)),'[]'),
      'invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'owner',i.owner=u,'status',i.status,'name',case when i.owner=u and i.claimant is null then 'Waiting for friend' else traction_social.label(case when i.owner=u then i.claimant else i.owner end) end,'expiresAt',i.expires_at)) from traction_social.invites i where (i.owner=u or i.claimant=u) and i.status in ('open','pending') and i.expires_at>now()),'[]'),
      'groups',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'title',q.title,'status',q.status,'closed',q.closed)) from (select g.id,g.title,m.status,g.closed from traction_social.groups g join traction_social.members m on m.group_id=g.id where m.user_id=u and m.status not in ('left','declined') and not traction_social.blocked(u,g.host) order by g.created_at desc limit 30) q),'[]'),
      'catalog',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name) from public.traction_master_exercises),'[]'));
  elsif cmd='set_name' then
    insert into traction_social.profiles values(u,trim(p->>'name')) on conflict(user_id) do update set display_name=excluded.display_name;
  elsif cmd='new_invite' then
    if not exists(select 1 from traction_social.profiles where user_id=u) then raise exception 'Choose a display name first'; end if;
    if (select count(*) from traction_social.invites where owner=u and created_at>now()-interval '1 day')>=10 then raise exception 'Daily invitation limit reached'; end if;
    code:=gen_random_uuid()::text;
    insert into traction_social.invites(owner,code_hash) values(u,encode(sha256(convert_to(code,'UTF8')),'hex'));
    return jsonb_build_object('code',code);
  elsif cmd='claim_invite' then
    if not exists(select 1 from traction_social.profiles where user_id=u) then raise exception 'Choose a display name first'; end if;
    bucket:=date_trunc('hour',now());
    insert into traction_social.attempts values(u,bucket,1) on conflict(owner,bucket) do update set attempts=traction_social.attempts.attempts+1 returning attempts into n;
    if n>10 then return jsonb_build_object('error','Too many attempts. Try again later.'); end if;
    select * into inv from traction_social.invites where code_hash=encode(sha256(convert_to(lower(trim(p->>'code')),'UTF8')),'hex') for update;
    if inv.id is null or inv.owner=u or inv.status<>'open' or inv.expires_at<=now() or traction_social.blocked(u,inv.owner) or traction_social.connected(u,inv.owner) then
      return jsonb_build_object('error','Invitation is unavailable.');
    end if;
    update traction_social.invites set claimant=u,status='pending' where id=inv.id;
  elsif cmd='respond_invite' then
    select * into inv from traction_social.invites where id=(p->>'id')::uuid and (owner=u or claimant=u) for update;
    action:=p->>'action';
    if inv.id is null or inv.expires_at<=now() or inv.status not in ('open','pending') then raise exception 'Invitation unavailable'; end if;
    if action='accept' and inv.owner=u and inv.status='pending' and not traction_social.blocked(u,inv.claimant) then
      insert into traction_social.friends values(least(u,inv.claimant),greatest(u,inv.claimant)) on conflict do nothing;
      update traction_social.invites set status='accepted' where id=inv.id;
    elsif action='decline' or (action='cancel' and inv.owner=u) then
      update traction_social.invites set status=case when action='cancel' then 'canceled' else 'declined' end where id=inv.id;
    else raise exception 'Invalid invitation action'; end if;
  elsif cmd in ('remove_friend','block') then
    v:=(p->>'id')::uuid;
    if v=u or not traction_social.connected(u,v) then raise exception 'Friend unavailable'; end if;
    delete from traction_social.friends where a=least(u,v) and b=greatest(u,v);
    if cmd='block' then
      insert into traction_social.blocks values(u,v) on conflict do nothing;
      update traction_social.invites set status='canceled' where (owner=u and claimant=v or owner=v and claimant=u) and status in ('open','pending');
      update traction_social.members m set status='left',share_progress=false,share_relative=false,progress_count=null,relative=null,revision=revision+1 where
        (m.user_id=v and exists(select 1 from traction_social.groups g where g.id=m.group_id and g.host=u)) or
        (m.user_id=u and exists(select 1 from traction_social.members other where other.group_id=m.group_id and other.user_id=v) and not exists(select 1 from traction_social.groups host_group where host_group.id=m.group_id and host_group.host=u));
    end if;
  elsif cmd='create_group' then
    gid:=(p->>'id')::uuid;
    if exists(select 1 from traction_social.groups where id=gid and host=u) then return traction_social.group_view(u,gid); end if;
    if jsonb_typeof(p->'friends')<>'array' or jsonb_array_length(p->'friends') not between 1 and 3 then raise exception 'Choose one to three friends'; end if;
    plan:=traction_social.validate_plan(p->'plan');
    insert into traction_social.groups(id,host,title,plan) values(gid,u,trim(p->>'title'),plan);
    insert into traction_social.members(group_id,user_id,status) values(gid,u,'accepted');
    for v in select value::uuid from jsonb_array_elements_text(p->'friends') loop
      if not traction_social.connected(u,v) then raise exception 'Only accepted friends can join'; end if;
      insert into traction_social.members(group_id,user_id,status) values(gid,v,'invited');
    end loop;
    return traction_social.group_view(u,gid);
  else
    gid:=(p->>'id')::uuid;
    select * into g from traction_social.groups where id=gid for update;
    select * into me from traction_social.members where group_id=gid and user_id=u for update;
    if me.user_id is null or me.status in ('left','declined') or traction_social.blocked(u,g.host) then raise exception 'Group unavailable'; end if;
    if cmd='group_get' then return traction_social.group_view(u,gid); end if;
    if cmd='accept_group' and me.status='invited' and not g.closed and traction_social.connected(u,g.host) then
      update traction_social.members set status='accepted' where group_id=gid and user_id=u;
    elsif cmd in ('leave_group','decline_group') and u<>g.host then
      update traction_social.members set status=case when me.status='invited' then 'declined' else 'left' end,share_progress=false,share_relative=false,progress_count=null,relative=null,revision=revision+1 where group_id=gid and user_id=u;
      if not exists(select 1 from traction_social.members where group_id=gid and status in ('invited','accepted','training')) then
        update traction_social.groups set closed=true where id=gid;
      end if;
      return jsonb_build_object('ok',true);
    elsif cmd='close_group' and u=g.host then
      update traction_social.groups set closed=true where id=gid;
      update traction_social.members set status='declined' where group_id=gid and status='invited';
    elsif cmd='group_start' and (me.status='training' or (me.status='accepted' and not g.closed)) then
      if exists(select 1 from public.traction_documents d cross join lateral jsonb_array_elements(d.data->'sessions') s
        where d.user_id=u and s->>'endedAt' is null and s->>'sessionID'<>me.session_id::text) then
        raise exception 'Finish or sync your current workout before joining';
      end if;
      update traction_social.members set status='training',started_at=coalesce(started_at,now()) where group_id=gid and user_id=u;
    elsif cmd='group_preferences' and me.status in ('accepted','training','finished') then
      if me.revision is distinct from (p->>'memberRevision')::integer then raise exception 'Sharing settings changed. Refresh and try again'; end if;
      update traction_social.members set share_progress=coalesce((p->>'shareProgress')::boolean,false),share_relative=coalesce((p->>'shareRelative')::boolean,false),
        progress_count=null,relative=null,revision=revision+1 where group_id=gid and user_id=u;
    elsif cmd='group_sync' and me.status in ('training','finished') then
      if me.revision is distinct from (p->>'memberRevision')::integer or g.revision is distinct from (p->>'revision')::integer then raise exception 'Group changed. Refresh and try again'; end if;
      if p->'protectedIds' is null or jsonb_typeof(p->'protectedIds')<>'array' or jsonb_array_length(p->'protectedIds')>40 then raise exception 'Invalid progress'; end if;
      if p->>'progress' is null or (p->>'progress')::integer not between 0 and jsonb_array_length(g.plan) then raise exception 'Invalid progress'; end if;
      update traction_social.members set
        protected_ids=coalesce((select jsonb_agg(distinct b->>'id') from jsonb_array_elements(g.plan) b where me.protected_ids ? (b->>'id') or p->'protectedIds' ? (b->>'id')),'[]'),
        share_progress=me.share_progress and coalesce(p->>'status','training')<>'left',
        share_relative=me.share_relative and coalesce(p->>'status','training')<>'left',
        progress_count=case when me.share_progress and coalesce(p->>'status','training')<>'left' then (p->>'progress')::integer end,
        relative=case when me.share_relative and coalesce(p->>'status','training')<>'left' and p->>'relative' in ('stable','moderate','substantial','insufficient') then p->>'relative' end,
        progress_revision=g.revision,revision=revision+1,status=case when p->>'status'='left' then 'left' when p->>'status'='finished' or me.status='finished' then 'finished' else 'training' end
        where group_id=gid and user_id=u;
      if p->>'status'='left' and u=g.host then
        update traction_social.groups set closed=true where id=gid;
        update traction_social.members set status='declined' where group_id=gid and status='invited';
      elsif not exists(select 1 from traction_social.members where group_id=gid and status in ('invited','accepted','training')) then
        update traction_social.groups set closed=true where id=gid;
      end if;
      if p->>'status'='left' then return jsonb_build_object('ok',true); end if;
    elsif cmd in ('plan_update','respond_proposal') and u=g.host and not g.closed then
      if g.revision is distinct from (p->>'revision')::integer then raise exception 'Plan changed. Refresh and retry'; end if;
      if cmd='respond_proposal' then
        select * into proposal from traction_social.proposals where id=(p->>'proposal')::uuid and group_id=gid for update;
        if proposal.id is null then raise exception 'Proposal unavailable'; end if;
        delete from traction_social.proposals where id=proposal.id;
        if not coalesce((p->>'accept')::boolean,false) then return traction_social.group_view(u,gid); end if;
        if not exists(select 1 from traction_social.members where group_id=gid and user_id=proposal.author and status in ('accepted','training')) or traction_social.blocked(u,proposal.author) then raise exception 'Proposal unavailable'; end if;
        plan:=traction_social.validate_plan(g.plan||jsonb_build_array(proposal.block));
      else plan:=traction_social.validate_plan(p->'plan'); end if;
      if exists(select 1 from jsonb_array_elements(g.plan) with ordinality old(b,pos)
        where exists(select 1 from traction_social.members m where m.group_id=gid and m.protected_ids ? (old.b->>'id'))
        and not exists(select 1 from jsonb_array_elements(plan) with ordinality new(b,pos) where new.b=old.b and new.pos=old.pos))
        then raise exception 'A participant has already started that block'; end if;
      update traction_social.groups set plan=command.plan,revision=revision+1 where id=gid;
      -- Completed blocks cannot change. Preserve the last valid finished recap
      -- while the remaining participants follow the revised plan.
      update traction_social.members set progress_revision=g.revision+1,
        progress_count=case when progress_count is not null then least(progress_count,jsonb_array_length(command.plan)) end
        where group_id=gid and status='finished' and progress_revision=g.revision;
    elsif cmd='propose_add' and me.status in ('accepted','training') and not g.closed then
      b:=traction_social.validate_plan(jsonb_build_array(p->'block'))->0;
      if (select count(*) from traction_social.proposals where group_id=gid)>=40 then raise exception 'Too many pending proposals'; end if;
      insert into traction_social.proposals(group_id,author,block) values(gid,u,b);
    elsif cmd='cheer' and me.status in ('accepted','training','finished') then
      v:=(p->>'target')::uuid;
      if not exists(select 1 from traction_social.members where group_id=gid and user_id=v and status in ('accepted','training','finished')) or traction_social.blocked(u,v) then raise exception 'Participant unavailable'; end if;
      insert into traction_social.cheers values(gid,u,v) on conflict do nothing;
    else raise exception 'Action unavailable'; end if;
    return traction_social.group_view(u,gid);
  end if;
  return jsonb_build_object('ok',true);
end $$;
revoke all on all functions in schema traction_social from public,anon,authenticated;
grant usage on schema traction_social to authenticated;
grant execute on function traction_social.command(text,jsonb) to authenticated;
create function public.social_command(command text,payload jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select traction_social.command(command,payload); $$;
revoke all on function public.social_command(text,jsonb) from public,anon;
grant execute on function public.social_command(text,jsonb) to authenticated;
commit;
