create table public.dumbworkouts_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (length(key) between 1 and 100),
  value jsonb,
  primary key (user_id, key)
);

alter table public.dumbworkouts_state enable row level security;
revoke all on public.dumbworkouts_state from public, anon, authenticated;
grant select, insert, update on public.dumbworkouts_state to authenticated;

create policy workout_state_owner on public.dumbworkouts_state
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.dumbworkouts_merge_history(account_id uuid, incoming jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.dumbworkouts_state as state (user_id, key, value)
  values (account_id, 'history', incoming)
  on conflict (user_id, key) do update set value = (
    select coalesce(jsonb_agg(entry order by entry->>'date'), '[]'::jsonb)
    from (
      select distinct on (entry->>'date') entry
      from (
        select entry, 0 as priority from jsonb_array_elements(state.value) as prior(entry)
        union all
        select entry, 1 as priority from jsonb_array_elements(excluded.value) as new(entry)
      ) all_entries
      order by entry->>'date' desc, (entry ? 'feel') desc, priority desc
      limit 500
    ) recent
  );
$$;

revoke all on function public.dumbworkouts_merge_history(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.dumbworkouts_merge_history(uuid, jsonb) to authenticated;
