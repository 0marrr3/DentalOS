-- Square billing: environment isolation, checkout/payment/invoice state, retry-safe events,
-- and an entitlement check that expires.
--
-- Safe to apply before the new Edge Functions are deployed: the older functions omit the new
-- columns, and every default below describes what they were (Sandbox, already-processed).

-- ---------- copy of both tables as they were ----------
-- Outside the API: no browser or function role can reach this schema. Drop it once billing has settled.
create schema if not exists billing_backup;
revoke all on schema billing_backup from public;
create table billing_backup.billing_subscriptions_pre_hardening as select * from public.billing_subscriptions;
create table billing_backup.square_webhook_events_pre_hardening as select * from public.square_webhook_events;
alter table billing_backup.billing_subscriptions_pre_hardening enable row level security;
alter table billing_backup.square_webhook_events_pre_hardening enable row level security;
revoke all on all tables in schema billing_backup from public, anon, authenticated, service_role;

-- ---------- billing_subscriptions ----------
alter table public.billing_subscriptions
  -- A writer that does not name its environment can only ever produce a Sandbox row.
  add column if not exists environment text not null default 'sandbox',
  add column if not exists square_order_id text,
  -- null on rows created before this migration
  add column if not exists checkout_state text,
  add column if not exists checkout_return_url text,
  add column if not exists payment_status text,
  add column if not exists initial_paid_at timestamptz,
  -- The payment that paid for the current period: the first one, then each renewal.
  add column if not exists funding_payment_id text,
  add column if not exists funding_refunded_amount integer not null default 0,
  add column if not exists latest_invoice_id text,
  add column if not exists latest_invoice_status text,
  add column if not exists latest_invoice_charge_failed boolean not null default false,
  add column if not exists cancel_at date,
  add column if not exists disputes jsonb not null default '{}'::jsonb,
  add column if not exists last_synced_at timestamptz,
  -- Optimistic lock: every write names the version it read.
  add column if not exists row_version integer not null default 0;

alter table public.billing_subscriptions
  drop constraint if exists billing_subscriptions_status_check,
  add constraint billing_subscriptions_status_check check (status in
    ('PENDING','ACTIVE','PAST_DUE','PAUSED','CANCELED','DEACTIVATED','FAILED','REFUNDED','DISPUTED')),
  add constraint billing_subscriptions_checkout_state_check
    check (checkout_state in ('creating','open','paid','closed')),
  -- Ties each row's environment and plan to the Square variation that was sold. A Sandbox row
  -- cannot be relabelled as production, and a production row cannot carry a Sandbox plan.
  add constraint billing_subscriptions_environment_variation_check check (
    (environment, plan_name, square_plan_variation_id) in (
      ('sandbox',    'monthly', '2JA55XYYNHBEOUDI5QZEKWIV'),
      ('sandbox',    'annual',  'RLPKGCR5HXD3FVA65HNIHYOL'),
      ('production', 'monthly', 'SDUBTQXVPFD5F4HOWYQAK2CG'),
      ('production', 'annual',  '74WORKETYSJFB5SL2GNV5U77')
    ));

-- One unfinished checkout per student per environment, however many tabs or clicks.
create unique index if not exists billing_subscriptions_one_open_checkout_uidx
  on public.billing_subscriptions (user_id, environment)
  where checkout_state in ('creating','open');
create unique index if not exists billing_subscriptions_order_uidx
  on public.billing_subscriptions (square_order_id) where square_order_id is not null;
create index if not exists billing_subscriptions_funding_payment_idx
  on public.billing_subscriptions (funding_payment_id) where funding_payment_id is not null;
create index if not exists billing_subscriptions_customer_idx
  on public.billing_subscriptions (environment, square_customer_id) where square_customer_id is not null;

-- ---------- square_webhook_events ----------
-- An event is finished only when status says so. Failed events stay 'failed' and are retried.
alter table public.square_webhook_events
  add column if not exists environment text not null default 'sandbox',
  add column if not exists status text not null default 'processed',
  add column if not exists attempts integer not null default 1,
  add column if not exists detail text,
  add column if not exists object_id text,
  add column if not exists received_at timestamptz not null default now(),
  alter column processed_at drop not null,
  add constraint square_webhook_events_environment_check check (environment in ('sandbox','production')),
  add constraint square_webhook_events_status_check
    check (status in ('received','processed','ignored','review','failed'));
create index if not exists square_webhook_events_attention_idx
  on public.square_webhook_events (received_at desc) where status in ('received','review','failed');

-- ---------- which environment unlocks features ----------
-- Everything starts off. Sandbox is not an option, so a test payment can never unlock anything.
-- entitlement_environment: whether production subscriptions unlock Student Plus.
-- checkout_open: whether new subscriptions can be bought. Closing it does not affect subscribers.
create table if not exists public.billing_settings (
  id boolean primary key default true check (id),
  entitlement_environment text not null default 'none'
    check (entitlement_environment in ('none','production')),
  checkout_open boolean not null default false,
  check (not checkout_open or entitlement_environment = 'production'),
  updated_at timestamptz not null default now()
);
insert into public.billing_settings (id) values (true) on conflict (id) do nothing;

-- ---------- access ----------
alter table public.billing_subscriptions enable row level security;
alter table public.square_webhook_events enable row level security;
alter table public.billing_settings enable row level security;

revoke all on public.billing_subscriptions, public.square_webhook_events, public.billing_settings
  from public, anon, authenticated;
revoke all on public.billing_settings from service_role;
-- Students read their own rows (existing RLS policy). Only the service role writes.
grant select on public.billing_subscriptions, public.billing_settings to authenticated;
grant select, insert, update on public.billing_subscriptions, public.square_webhook_events to service_role;
-- Read-only even for the service role: switching it is an owner action in the SQL editor.
grant select on public.billing_settings to service_role;

drop policy if exists "Signed-in users can read billing settings" on public.billing_settings;
create policy "Signed-in users can read billing settings"
  on public.billing_settings for select to authenticated using (true);

-- Student Plus = active subscription, verified first payment, in the environment that counts,
-- and still inside a period that was paid for. The extra day covers a renewal in progress.
create or replace function public.has_student_plus() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1
    from public.billing_subscriptions b
    join public.billing_settings s on s.entitlement_environment = b.environment
    where b.user_id = (select auth.uid())
      and b.status = 'ACTIVE'
      and b.initial_payment_verified is true
      and b.current_period_end + interval '1 day' > now()
  );
$$;
revoke all on function public.has_student_plus() from public, anon;
grant execute on function public.has_student_plus() to authenticated;
