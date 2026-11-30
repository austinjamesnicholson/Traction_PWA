-- Additive tester feedback, exercise-review queue, and curated shared exercises.
begin;
create table public.traction_feedback (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 page text not null check(length(page) between 1 and 100), message text not null check(length(trim(message)) between 1 and 4000),
 client_version text not null default '' check(length(client_version)<=100), status text not null default 'new' check(status in ('new','reviewed','resolved')),
 created_at timestamptz not null default now()
);
create index traction_feedback_owner on public.traction_feedback(user_id,created_at desc);
create index traction_feedback_queue on public.traction_feedback(status,created_at desc);
alter table public.traction_feedback enable row level security;
revoke all on public.traction_feedback from public,anon,authenticated;
grant select on public.traction_feedback to authenticated;
grant insert(id,user_id,page,message,client_version) on public.traction_feedback to authenticated;
create policy "Own feedback read" on public.traction_feedback for select to authenticated using((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create policy "Own feedback submit" on public.traction_feedback for insert to authenticated with check((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create table public.traction_exercise_requests (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 120),primary_muscles text not null default '' check(length(primary_muscles)<=160),secondary_muscles text not null default '' check(length(secondary_muscles)<=160),
 movement_type text not null default '' check(movement_type in ('','Push','Pull','Legs','Core','Cardio','Other')),equipment text not null default '' check(length(equipment)<=80),notes text not null default '' check(length(notes)<=2000),
 status text not null default 'pending' check(status in ('pending','approved','declined')),admin_notes text not null default '' check(length(admin_notes)<=2000),created_at timestamptz not null default now()
);
create index traction_exercise_requests_owner on public.traction_exercise_requests(user_id,created_at desc);
create index traction_exercise_requests_queue on public.traction_exercise_requests(status,created_at desc);
alter table public.traction_exercise_requests enable row level security;
revoke all on public.traction_exercise_requests from public,anon,authenticated;
grant select on public.traction_exercise_requests to authenticated;
grant insert(id,user_id,name,primary_muscles,secondary_muscles,movement_type,equipment,notes) on public.traction_exercise_requests to authenticated;
create policy "Own exercise requests read" on public.traction_exercise_requests for select to authenticated using((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create policy "Own exercise requests submit" on public.traction_exercise_requests for insert to authenticated with check((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create table public.traction_master_exercises (
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 120),primary_muscles text not null check(length(trim(primary_muscles)) between 1 and 160),secondary_muscles text not null default '' check(length(secondary_muscles)<=160),
 movement_type text not null check(movement_type in ('Push','Pull','Legs','Core','Cardio','Other')),
 equipment text not null check(equipment in ('Bodyweight','Dumbbells','Barbell','Stack & pin machine','Plate-loaded machine','Cable machine','Resistance bands','Kettlebells','Other')),
 notes text not null default '' check(length(notes)<=2000),created_at timestamptz not null default now()
);
create unique index traction_master_exercises_name on public.traction_master_exercises(lower(name));
alter table public.traction_master_exercises enable row level security;
revoke all on public.traction_master_exercises from public,anon,authenticated;
grant select on public.traction_master_exercises to authenticated;
create policy "Shared exercises read" on public.traction_master_exercises for select to authenticated using(coalesce((select auth.jwt())->>'is_anonymous','false')='false');
-- Admins complete the request in Table Editor, then publish via SQL Editor.
create function public.publish_traction_exercise(request_id uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.traction_exercise_requests; published uuid;
begin
 select * into strict r from public.traction_exercise_requests where id=request_id for update;
 insert into public.traction_master_exercises(name,primary_muscles,secondary_muscles,movement_type,equipment,notes)
 values(r.name,r.primary_muscles,r.secondary_muscles,r.movement_type,r.equipment,r.notes) returning id into published;
 update public.traction_exercise_requests set status='approved' where id=request_id;
 return published;
end $$;
revoke all on function public.publish_traction_exercise(uuid) from public,anon,authenticated;
grant execute on function public.publish_traction_exercise(uuid) to service_role;
grant all on public.traction_feedback,public.traction_exercise_requests,public.traction_master_exercises to service_role;
commit;
