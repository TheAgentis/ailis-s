begin;
create table if not exists public.library_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint payload_object check (jsonb_typeof(payload) = 'object'),
  constraint payload_size check (octet_length(payload::text) <= 1048576)
);
alter table public.library_state enable row level security;
revoke all on public.library_state from anon, authenticated;
grant select, insert, update, delete on public.library_state to authenticated;
create policy "Read own library" on public.library_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own library" on public.library_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own library" on public.library_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own library" on public.library_state for delete to authenticated using ((select auth.uid()) = user_id);
commit;
