-- The billing part of the live database as it stood on 2027-01-01, before this change, with
-- made-up rows in the same shapes. For tests only; never run this against a real project.
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
-- Supabase opens new public tables to every API role by default.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;

create table public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_email text not null,
  plan_name text not null check (plan_name in ('monthly','annual')),
  square_plan_variation_id text not null,
  square_payment_link_id text,
  checkout_url text,
  square_customer_id text,
  square_subscription_id text unique,
  status text not null default 'PENDING'
    constraint billing_subscriptions_status_check check (status in ('PENDING','ACTIVE','PAUSED','CANCELED','DEACTIVATED','FAILED')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  initial_payment_verified boolean not null default false,
  square_payment_id text,
  square_subscription_status text
);
create index billing_subscriptions_user_id_created_idx on public.billing_subscriptions (user_id, created_at desc);
create unique index billing_subscriptions_square_payment_id_uidx on public.billing_subscriptions (square_payment_id) where square_payment_id is not null;
create table public.square_webhook_events (
  event_id text primary key, event_type text not null, processed_at timestamptz not null default now()
);
alter table public.billing_subscriptions enable row level security;
alter table public.square_webhook_events enable row level security;
revoke all on public.billing_subscriptions, public.square_webhook_events from anon, authenticated, service_role;
grant select on public.billing_subscriptions to authenticated;
grant select, insert, update on public.billing_subscriptions to service_role;
grant select, insert, delete on public.square_webhook_events to service_role;
create policy "Users can view their own billing subscriptions" on public.billing_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create function public.has_student_plus() returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.billing_subscriptions b
    where b.user_id = (select auth.uid()) and b.status = 'ACTIVE' and b.initial_payment_verified is true) $$;

insert into auth.users values
  ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002'), ('00000000-0000-4000-8000-000000000009');
-- Several unfinished Sandbox checkouts for one tester, one of them paid but never activated.
insert into public.billing_subscriptions
  (user_id, account_email, plan_name, square_plan_variation_id, square_payment_link_id, initial_payment_verified, square_payment_id) values
  ('00000000-0000-4000-8000-000000000009','old@example.com','monthly','2JA55XYYNHBEOUDI5QZEKWIV','old1',true,'oldpay'),
  ('00000000-0000-4000-8000-000000000009','old@example.com','monthly','2JA55XYYNHBEOUDI5QZEKWIV','old2',false,null),
  ('00000000-0000-4000-8000-000000000009','old@example.com','annual','RLPKGCR5HXD3FVA65HNIHYOL','old3',false,null);
insert into public.square_webhook_events (event_id, event_type) values ('old-event','payment.updated');
