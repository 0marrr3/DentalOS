alter table public.billing_subscriptions
  add column if not exists initial_payment_verified boolean not null default false,
  add column if not exists square_payment_id text,
  add column if not exists square_subscription_status text;

create unique index if not exists billing_subscriptions_square_payment_id_uidx
  on public.billing_subscriptions (square_payment_id)
  where square_payment_id is not null;

create table if not exists public.square_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.square_webhook_events enable row level security;

revoke all on table public.square_webhook_events from anon, authenticated;
