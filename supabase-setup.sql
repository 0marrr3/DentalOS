-- DentalOS cloud database setup (run in Supabase SQL Editor)
create extension if not exists pgcrypto;

create table if not exists public.clinical_entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 100),
  date date not null,
  duration numeric(5,2) not null default 0 check (duration >= 0 and duration <= 24),
  category text not null,
  setting text not null default '',
  activity text not null default '',
  skills text not null default '',
  reflection text not null,
  goals text not null default '',
  "createdAt" timestamptz,
  "updatedAt" timestamptz
);

alter table public.clinical_entries enable row level security;

drop policy if exists "Users can read own clinical entries" on public.clinical_entries;
create policy "Users can read own clinical entries"
on public.clinical_entries for select to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert own clinical entries" on public.clinical_entries;
create policy "Users can insert own clinical entries"
on public.clinical_entries for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update own clinical entries" on public.clinical_entries;
create policy "Users can update own clinical entries"
on public.clinical_entries for update to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete own clinical entries" on public.clinical_entries;
create policy "Users can delete own clinical entries"
on public.clinical_entries for delete to authenticated
using (auth.uid() = user_id);

create index if not exists clinical_entries_user_date_idx
on public.clinical_entries (user_id, date desc);

-- Private bucket for personal study materials. Add policies before enabling uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-materials', 'study-materials', false, 524288000, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists "Users can read own study materials" on storage.objects;
create policy "Users can read own study materials"
on storage.objects for select to authenticated
using (bucket_id = 'study-materials' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can upload own study materials" on storage.objects;
create policy "Users can upload own study materials"
on storage.objects for insert to authenticated
with check (bucket_id = 'study-materials' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can delete own study materials" on storage.objects;
create policy "Users can delete own study materials"
on storage.objects for delete to authenticated
using (bucket_id = 'study-materials' and (storage.foldername(name))[1] = auth.uid()::text);
