-- DentalOS study platform: sources, notes, flashcards, AI usage and entitlement.
-- Every table is owner-only through RLS. Composite (id, user_id) foreign keys stop a
-- row from pointing at another user's parent row.

-- The Square Edge Functions use the service role, which had no privileges on these
-- tables, so checkouts and verified payments could not be recorded.
grant select, insert, update on public.billing_subscriptions to service_role;
grant select, insert, delete on public.square_webhook_events to service_role;

create table public.study_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course text not null check (course in ('DSA','DSB')),
  title text not null check (char_length(title) between 1 and 200),
  file_name text check (char_length(file_name) <= 255),
  kind text not null check (kind in ('pdf','docx','txt','md','paste')),
  storage_path text,
  byte_size bigint,
  page_count integer,
  char_count integer not null default 0,
  status text not null check (status in ('ready','partial','needs_ocr')),
  status_detail text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (storage_path is null or split_part(storage_path, '/', 1) = user_id::text)
);
create index study_sources_user_idx on public.study_sources (user_id, created_at desc);

create table public.study_source_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null,
  user_id uuid not null default auth.uid(),
  seq integer not null,
  page integer,
  label text not null,
  content text not null check (char_length(content) <= 4000),
  unique (source_id, seq),
  foreign key (source_id, user_id) references public.study_sources (id, user_id) on delete cascade
);
create index study_source_chunks_user_idx on public.study_source_chunks (user_id);

create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course text not null check (course in ('DSA','DSB')),
  title text not null check (char_length(title) between 1 and 200),
  content text not null default '' check (char_length(content) <= 100000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  origin text not null default 'manual' check (origin in ('manual','ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index study_notes_user_idx on public.study_notes (user_id, updated_at desc);

create table public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course text not null check (course in ('DSA','DSB')),
  title text not null check (char_length(title) between 1 and 200),
  origin_label text check (char_length(origin_label) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index flashcard_decks_user_idx on public.flashcard_decks (user_id, created_at desc);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null,
  user_id uuid not null default auth.uid(),
  position integer not null default 0,
  front text not null check (char_length(front) between 1 and 2000),
  back text not null check (char_length(back) between 1 and 4000),
  style text not null default 'recall' check (style in ('recall','cloze','clinical')),
  difficulty text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  basis text not null default 'own' check (basis in ('source','general','own')),
  source_ref text check (char_length(source_ref) <= 400),
  source_quote text check (char_length(source_quote) <= 1000),
  ease numeric(4,2) not null default 2.5,
  interval_days numeric(7,2) not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (deck_id, user_id) references public.flashcard_decks (id, user_id) on delete cascade
);
create index flashcards_deck_idx on public.flashcards (deck_id, user_id, position);
create index flashcards_due_idx on public.flashcards (user_id, due_at);

create table public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null,
  user_id uuid not null default auth.uid(),
  rating text not null check (rating in ('again','hard','good','easy')),
  reviewed_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.flashcards (id, user_id) on delete cascade
);
create index flashcard_reviews_user_idx on public.flashcard_reviews (user_id, reviewed_at desc);
create index flashcard_reviews_card_idx on public.flashcard_reviews (card_id, user_id);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('notes','flashcards','assistant')),
  created_at timestamptz not null default now(),
  released_at timestamptz
);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['study_sources','study_source_chunks','study_notes','flashcard_decks','flashcards','flashcard_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Owner can read" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owner can insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owner can update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owner can delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Usage rows are readable by their owner but only written by the functions below.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;
create policy "Owner can read" on public.ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger study_notes_touch before update on public.study_notes
  for each row execute function public.touch_updated_at();
create trigger flashcard_decks_touch before update on public.flashcard_decks
  for each row execute function public.touch_updated_at();
create trigger flashcards_touch before update on public.flashcards
  for each row execute function public.touch_updated_at();

-- Premium = ACTIVE subscription AND a verified first payment. Nothing else counts.
create function public.has_student_plus() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.billing_subscriptions b
    where b.user_id = (select auth.uid())
      and b.status = 'ACTIVE'
      and b.initial_payment_verified is true
  );
$$;

create function public.ai_usage_status() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'used_day', count(*) filter (where created_at > now() - interval '24 hours'),
    'day_limit', 20,
    'used_month', count(*),
    'month_limit', 200)
  from public.ai_usage
  where user_id = (select auth.uid()) and released_at is null
    and created_at > now() - interval '30 days';
$$;

-- Checks entitlement and allowance and records the request in one locked step, so
-- parallel requests cannot slip past the limit.
create function public.consume_ai_usage(p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  s jsonb;
  new_id uuid;
begin
  if uid is null then return jsonb_build_object('allowed', false, 'reason', 'unauthenticated'); end if;
  if not public.has_student_plus() then
    return jsonb_build_object('allowed', false, 'reason', 'premium_required');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || uid::text, 0));
  s := public.ai_usage_status();
  if (s->>'used_day')::int >= (s->>'day_limit')::int then
    return s || jsonb_build_object('allowed', false, 'reason', 'daily_limit');
  end if;
  if (s->>'used_month')::int >= (s->>'month_limit')::int then
    return s || jsonb_build_object('allowed', false, 'reason', 'monthly_limit');
  end if;
  insert into public.ai_usage (user_id, kind) values (uid, p_kind) returning id into new_id;
  return public.ai_usage_status() || jsonb_build_object('allowed', true, 'usage_id', new_id);
end $$;

-- Gives a request back after a failed AI call. Capped, because a signed-in user can
-- call this directly: at most 5 per day and only within 3 minutes of the request.
create function public.release_ai_usage(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || uid::text, 0));
  if (select count(*) from public.ai_usage
      where user_id = uid and released_at > now() - interval '24 hours') >= 5 then
    return false;
  end if;
  update public.ai_usage set released_at = now()
    where id = p_id and user_id = uid and released_at is null
      and created_at > now() - interval '3 minutes';
  return found;
end $$;

-- Saves a deck and its cards together, so a dropped connection never leaves half a deck.
create function public.save_flashcard_deck(p_deck jsonb, p_cards jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare d uuid;
begin
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 200 then
    raise exception 'A deck needs between 1 and 200 cards';
  end if;
  insert into public.flashcard_decks (course, title, origin_label)
    values (p_deck->>'course', p_deck->>'title', p_deck->>'origin_label') returning id into d;
  insert into public.flashcards (deck_id, position, front, back, style, difficulty, basis, source_ref, source_quote)
    select d, c.ord, c.v->>'front', c.v->>'back', coalesce(c.v->>'style','recall'),
      coalesce(c.v->>'difficulty','medium'), coalesce(c.v->>'basis','own'), c.v->>'source_ref', c.v->>'source_quote'
    from jsonb_array_elements(p_cards) with ordinality as c(v, ord);
  return d;
end $$;

-- Spaced repetition (SM-2 style): updates the card's schedule and logs the review.
create function public.review_flashcard(p_card uuid, p_rating text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  c public.flashcards;
  e numeric; i numeric; r int; l int; due timestamptz;
begin
  if p_rating is null or p_rating not in ('again','hard','good','easy') then raise exception 'Invalid rating'; end if;
  select * into c from public.flashcards where id = p_card for update;
  if not found then raise exception 'Card not found'; end if;
  e := c.ease; r := c.reps; l := c.lapses;
  if p_rating = 'again' then
    r := 0; l := l + 1; i := 0; e := e - 0.2;
  elsif p_rating = 'hard' then
    r := r + 1; i := greatest(1, c.interval_days * 1.2); e := e - 0.15;
  elsif p_rating = 'good' then
    i := case when r = 0 then 1 when r = 1 then 3 else greatest(1, c.interval_days * e) end; r := r + 1;
  else
    i := case when r = 0 then 3 when r = 1 then 6 else greatest(1, c.interval_days * e * 1.3) end; r := r + 1; e := e + 0.15;
  end if;
  e := least(3.0, greatest(1.3, e)); i := least(365, i);
  due := case when i = 0 then now() + interval '10 minutes' else now() + i * interval '1 day' end;
  update public.flashcards set ease = e, interval_days = i, reps = r, lapses = l, due_at = due, last_reviewed_at = now()
    where id = p_card;
  insert into public.flashcard_reviews (card_id, rating) values (p_card, p_rating);
  return jsonb_build_object('due_at', due, 'interval_days', i, 'reps', r, 'lapses', l, 'ease', e);
end $$;

revoke all on function public.touch_updated_at(), public.has_student_plus(), public.ai_usage_status(),
  public.consume_ai_usage(text), public.release_ai_usage(uuid),
  public.save_flashcard_deck(jsonb, jsonb), public.review_flashcard(uuid, text) from public, anon;
grant execute on function public.has_student_plus(), public.ai_usage_status(),
  public.consume_ai_usage(text), public.release_ai_usage(uuid),
  public.save_flashcard_deck(jsonb, jsonb), public.review_flashcard(uuid, text) to authenticated;

-- Private bucket for uploaded lecture files: 25 MB each, one folder per user.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-materials', 'study-materials', false, 26214400, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain', 'text/markdown'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Users can read own study materials" on storage.objects for select to authenticated
  using (bucket_id = 'study-materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users can upload own study materials" on storage.objects for insert to authenticated
  with check (bucket_id = 'study-materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users can delete own study materials" on storage.objects for delete to authenticated
  using (bucket_id = 'study-materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
