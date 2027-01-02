-- Snapshot of the billing_subscriptions table as it exists in the live project.
-- It was created outside migration history, before 20270101162851. Needed only to
-- rebuild the database from scratch (run it before that migration) and by the tests.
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
    check (status in ('PENDING','ACTIVE','PAUSED','CANCELED','DEACTIVATED','FAILED')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index billing_subscriptions_user_id_created_idx
  on public.billing_subscriptions (user_id, created_at desc);
alter table public.billing_subscriptions enable row level security;
create policy "Users can view their own billing subscriptions"
  on public.billing_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.billing_subscriptions from anon, authenticated;
grant select on public.billing_subscriptions to authenticated;
