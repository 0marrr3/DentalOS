-- Saved quizzes and attempts. Owner-only through RLS, like the other study tables.
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course text not null check (course in ('DSA','DSB')),
  title text not null check (char_length(title) between 1 and 200),
  difficulty text not null check (difficulty in ('easy','medium','hard','mixed')),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 30
    and pg_column_size(questions) <= 300000),
  question_count integer generated always as (jsonb_array_length(questions)) stored,
  origin_label text check (char_length(origin_label) <= 300),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index quizzes_user_idx on public.quizzes (user_id, created_at desc);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null,
  user_id uuid not null default auth.uid(),
  answers jsonb not null check (pg_column_size(answers) <= 200000),
  score numeric(5,1) not null check (score >= 0),
  total integer not null check (total > 0),
  completed_at timestamptz not null default now(),
  check (score <= total),
  foreign key (quiz_id, user_id) references public.quizzes (id, user_id) on delete cascade
);
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, completed_at desc);
create index quiz_attempts_quiz_idx on public.quiz_attempts (quiz_id, user_id);

alter table public.quizzes enable row level security;
alter table public.quiz_attempts enable row level security;
revoke all on public.quizzes, public.quiz_attempts from public, anon, authenticated;
-- No update: a finished attempt, and the questions it answered, stay as they were.
grant select, insert, delete on public.quizzes, public.quiz_attempts to authenticated;
create policy "Owner can read" on public.quizzes for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can insert" on public.quizzes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can delete" on public.quizzes for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can read" on public.quiz_attempts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can insert" on public.quiz_attempts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can delete" on public.quiz_attempts for delete to authenticated using ((select auth.uid()) = user_id);

-- Marks an attempt against the saved quiz. Multiple choice is marked here; short answers carry
-- the student's own mark (0, 0.5 or 1) after they have seen the model answer.
create function public.submit_quiz_attempt(p_quiz uuid, p_answers jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  qs jsonb; n integer; points numeric := 0; q jsonb; a jsonb; mark numeric; new_id uuid;
begin
  select questions into qs from public.quizzes where id = p_quiz;
  if not found then raise exception 'Quiz not found'; end if;
  n := jsonb_array_length(qs);
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) <> n then
    raise exception 'Every question needs an answer';
  end if;
  for i in 0 .. n - 1 loop
    q := qs->i; a := p_answers->i;
    if q->>'type' = 'mcq' then
      if (a->>'choice')::int = (q->>'answer_index')::int then points := points + 1; end if;
    else
      mark := coalesce((a->>'mark')::numeric, 0);
      if mark not in (0, 0.5, 1) then raise exception 'Invalid mark'; end if;
      points := points + mark;
    end if;
  end loop;
  insert into public.quiz_attempts (quiz_id, answers, score, total) values (p_quiz, p_answers, points, n) returning id into new_id;
  return jsonb_build_object('id', new_id, 'score', points, 'total', n);
end $$;
revoke all on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

-- Quizzes count towards the same AI allowance.
alter table public.ai_usage drop constraint ai_usage_kind_check,
  add constraint ai_usage_kind_check check (kind in ('notes','flashcards','assistant','quiz'));
