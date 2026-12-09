-- Remove the retired field without inferring a sex value from it.
begin;
create function public.traction_remove_retired_gender() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.data := new.data #- '{profile,gender}';
  if new.data #>> '{profile,sex}' is not null and new.data #>> '{profile,sex}' not in ('', 'Male', 'Female') then
    raise exception 'Invalid sex selection' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.traction_remove_retired_gender() from public, anon, authenticated;
create trigger traction_remove_retired_gender before insert or update of data on public.traction_documents
for each row execute function public.traction_remove_retired_gender();
update public.traction_documents set data=data #- '{profile,gender}', revision=revision+1, updated_at=now()
where (data->'profile') ? 'gender';
commit;
