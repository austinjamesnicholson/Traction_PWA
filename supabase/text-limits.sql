-- Enforce journal text limits for direct API writes as well as the PWA.
begin;
create function public.traction_text_within_limits(document jsonb) returns boolean language sql immutable strict security invoker set search_path='' as $$
 select
 not exists(select 1 from jsonb_path_query(document,'$.** ? (@.type() == "string")') value where length(value#>>'{}')>4000)
 and not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(document->'sets')='array' then document->'sets' else '[]'::jsonb end) item where length(item->>'notes')>2000)
 and not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(document->'skips')='array' then document->'skips' else '[]'::jsonb end) item where length(item->>'note')>2000)
 and not exists(select 1 from jsonb_array_elements(coalesce(document->'exerciseSettings','[]'::jsonb)) item where length(item->>'setupNotes')>2000)
 and not exists(select 1 from jsonb_array_elements(coalesce(document->'customExercises','[]'::jsonb)) item where length(item->>'name')>120 or length(item->>'majorMuscle')>160 or length(item->>'minorMuscle')>160 or length(item->>'setupNotes')>2000 or length(item->>'description')>2000)
 and coalesce(length(document->'profile'->'trainingPreferences'->>'anythingElse'),0)<=2000
 and coalesce(length(document->'profile'->>'firstName'),0)<=80
 and coalesce(length(document->'profile'->>'lastName'),0)<=80
 and coalesce(length(document->'profile'->>'gender'),0)<=80;
$$;
revoke all on function public.traction_text_within_limits(jsonb) from public,anon;
grant execute on function public.traction_text_within_limits(jsonb) to authenticated,service_role;
alter table public.traction_documents add constraint traction_documents_text_limits check(public.traction_text_within_limits(data));
commit;
