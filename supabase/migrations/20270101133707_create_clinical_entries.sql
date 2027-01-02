create table public.clinical_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  entry_date date not null default current_date,
  hours numeric(5,2) not null default 0 check (hours >= 0),
  category text not null default 'General',
  setting text,
  activities text,
  skills text[] not null default '{}',
  reflection text,
  next_steps text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index clinical_entries_user_date_idx
  on public.clinical_entries (user_id, entry_date desc);

alter table public.clinical_entries enable row level security;

create policy "Users can view their own clinical entries"
  on public.clinical_entries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own clinical entries"
  on public.clinical_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own clinical entries"
  on public.clinical_entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own clinical entries"
  on public.clinical_entries for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.clinical_entries to authenticated;
