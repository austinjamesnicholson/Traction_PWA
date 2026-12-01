-- Preserve the per-account hourly allowance and add a shared short cooldown.
begin;
alter table traction_private.ai_recommendation_rate_limits add column last_requested_at timestamptz not null default '-infinity';
create function traction_private.consume_ai_request_allowance() returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); current_time_at timestamptz; counter traction_private.ai_recommendation_rate_limits; retry_seconds integer;
begin
 if caller is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return jsonb_build_object('allowed',false,'retryAfterSeconds',60); end if;
 insert into traction_private.ai_recommendation_rate_limits(user_id,window_started_at,request_count,last_requested_at) values(caller,clock_timestamp(),0,'-infinity') on conflict(user_id) do nothing;
 select * into strict counter from traction_private.ai_recommendation_rate_limits where user_id=caller for update;
 current_time_at:=clock_timestamp();
 if counter.window_started_at<=current_time_at-interval '1 hour' then counter.window_started_at:=current_time_at; counter.request_count:=0; end if;
 if counter.request_count>=20 then
  retry_seconds:=greatest(1,ceil(extract(epoch from(counter.window_started_at+interval '1 hour'-current_time_at)))::int);
  return jsonb_build_object('allowed',false,'reason','hourly','retryAfterSeconds',retry_seconds);
 end if;
 if counter.last_requested_at>current_time_at-interval '15 seconds' then
  retry_seconds:=greatest(1,ceil(extract(epoch from(counter.last_requested_at+interval '15 seconds'-current_time_at)))::int);
  return jsonb_build_object('allowed',false,'reason','cooldown','retryAfterSeconds',retry_seconds);
 end if;
 update traction_private.ai_recommendation_rate_limits set window_started_at=counter.window_started_at,request_count=counter.request_count+1,last_requested_at=current_time_at where user_id=caller;
 return jsonb_build_object('allowed',true,'retryAfterSeconds',0);
end $$;
revoke all on function traction_private.consume_ai_request_allowance() from public,anon;
grant execute on function traction_private.consume_ai_request_allowance() to authenticated;
create function public.consume_ai_request_allowance() returns jsonb language sql security invoker set search_path='' as $$ select traction_private.consume_ai_request_allowance(); $$;
revoke all on function public.consume_ai_request_allowance() from public,anon;
grant execute on function public.consume_ai_request_allowance() to authenticated;
-- Older app/function versions consume the same counter and cannot bypass cooldown.
create or replace function traction_private.consume_ai_recommendation_quota() returns boolean language sql security invoker set search_path='' as $$ select (traction_private.consume_ai_request_allowance()->>'allowed')::boolean; $$;
commit;
