# Square billing for Student Plus

**Status: sales are open, first real payment still to be made.** On 2 January 2027 the readiness check passed
against production Square and sales were opened. Students can buy once the website is published and public. Do not
describe billing as proven until the last step of [Turning payments on](#turning-payments-on) is done.

## How it works

1. The Plan page asks `square-create-checkout` for a Square payment link.
2. Square tells `square-webhook` what happened. Coming back from the checkout page grants nothing.
3. The webhook checks the signature, then **asks Square for the current state** of whatever the
   event mentions. The event's own contents are never trusted, so late, repeated and out-of-order
   events all lead to the same answer.
4. `has_student_plus()` in the database decides access. It requires an `ACTIVE` subscription, a
   verified first payment, the right environment, and a period that has been paid for (plus one day
   for a renewal in progress).

| Function | Purpose | Supabase sign-in check |
| --- | --- | --- |
| `square-create-checkout` | Opens or reuses one checkout link | On |
| `square-webhook` | Receives Square events | **Off** (uses Square's signature) |
| `square-cancel-subscription` | Cancels at the end of the paid period | On |
| `billing-status` | What the Plan page shows; can re-check with Square | On |
| `square-setup-plans` | Read-only readiness check: secrets, merchant, location, plans, webhook | On |

`square-setup-plans` replaces the deployed version, which created catalog objects. This one cannot.

### Access rules

| Situation | Access |
| --- | --- |
| Payment failed, later succeeded on the same link | Unlocks |
| Wrong amount, currency, location or order | Locked, event marked `review` |
| Renewal invoice sent but not paid | Until the paid period ends, plus one day |
| Renewal charge failed | Locks at once, unlocks when that invoice is paid |
| Cancelled by the student | Until the paid period ends |
| Full refund of the current period | Locks |
| Partial refund | Stays unlocked |
| Dispute open or lost on the current period's payment | Locks; winning unlocks |

A refund does not cancel the subscription. Cancel it in Square too, or the next period is charged.

## What is live now

Checked on 2 January 2027.

| Part | State |
| --- | --- |
| Migration `20270101192710_square_billing_hardening` | Applied. Both tables were copied to `billing_backup` first |
| `square-create-checkout` v11 | This code. Refuses every purchase while sales are closed |
| `square-webhook` v11 | This code. Accepts production events only |
| `billing-status` v1, `square-cancel-subscription` v1 | This code |
| `square-setup-plans` v21 | This code. Read-only, and replaces the version that could create plans |
| `billing_settings` | `entitlement_environment = 'production'`, `checkout_open = true` |
| Published website | An older version with no payment page, until this repository is published |

## Settings

This code is production only. The Square address, merchant, location, plans and webhook address are fixed
in `supabase/functions/_shared/config.ts`, with no Sandbox option. Three Supabase Edge Function secrets
complete it. If any is missing, every billing function refuses to work.

| Name | Value |
| --- | --- |
| `SQUARE_ACCESS_TOKEN` | The **production** access token |
| `SQUARE_LOCATION_ID` | `LX8E0SWQ0YN3K` |
| `SQUARE_WEBHOOK_SIGNATURE_KEY` | The signature key of the **production** webhook |

Production Square accepted the token on 2 January 2027, and the readiness check found no problem with the
location, plans, prices, webhook address, webhook events or signature key. Run it again after changing any of them.

The access token needs these Square permissions: `ORDERS_READ`, `ORDERS_WRITE`, `PAYMENTS_READ`,
`PAYMENTS_WRITE`, `INVOICES_READ`, `SUBSCRIPTIONS_READ`, `SUBSCRIPTIONS_WRITE`, `DISPUTES_READ`,
`ITEMS_READ`, `MERCHANT_PROFILE_READ`. A personal access token has them all, and the readiness check
needs one to read the webhook.

Two switches live in the database table `billing_settings`. Only the owner can change them, in the SQL editor:

| Switch | Starts as | Meaning |
| --- | --- | --- |
| `entitlement_environment` | `none` | `production` lets paid subscriptions unlock Student Plus. Sandbox is not an allowed value |
| `checkout_open` | `false` | `true` lets students buy. Renewals, refunds and cancelling work either way |

Checkout answers only to `https://dentalos-06i0.netlify.app`, so previews cannot sell. This uses the browser's
`Origin` header, so it does not stop a signed-in person writing their own request, who could at most pay for
their own subscription.

## Production webhook

In the Square Developer Console, open the application, switch to **Production**, then
**Webhooks > Subscriptions > Add subscription**.

- URL, exactly: `https://znbwzhycrkqhctpbexff.supabase.co/functions/v1/square-webhook`
- API version: `2026-12-16`
- Events: tick exactly these

<!-- events:start -->
- `payment.created`
- `payment.updated`
- `refund.created`
- `refund.updated`
- `dispute.created`
- `dispute.state.updated`
- `subscription.created`
- `subscription.updated`
- `invoice.updated`
- `invoice.payment_made`
- `invoice.scheduled_charge_failed`
- `invoice.canceled`
- `invoice.refunded`
<!-- events:end -->

Save, then copy the **Signature key** into `SQUARE_WEBHOOK_SIGNATURE_KEY`. It is different from the
Sandbox key. The URL is part of the signature, so one extra slash makes every event fail.

Square's "Send test event" button uses invented IDs, so expect a `500` and a `failed` row with
"NOT_FOUND". That still proves the URL and signature are right; a bad signature gives `403`.

## Turning payments on

Keep this order.

1. **Done: apply the migration.** To undo a data problem, the original rows are in `billing_backup`.
2. **Done: deploy the five functions.**
3. **Done: store a working production access token,** in Supabase under **Edge Functions > Secrets**.
4. **Done: subscribe the production webhook** to all the events above.
5. **Done: pass the readiness check.** Repeat it at any time and expect `{"ready":true}`; otherwise the function
   log names each problem:
   `curl -X POST https://znbwzhycrkqhctpbexff.supabase.co/functions/v1/square-setup-plans -H "Authorization: Bearer <anon key>"`
6. **Done: open sales.** Still to do: **publish the website.** Its payment page is already on (`billing: true` in
   `public/config.js`); leave it on, because the Plan page is also where students cancel.
7. **Buy one real A$5 subscription yourself.** Check that Student Plus unlocks, cancel it, then refund it in
   Square. Two things can only be proved here: that a paid link creates a subscription, and that its payment
   carries the order from the link. Do this before making the site public. If it stays locked, close sales and read the events table below.

To stop sales: `update public.billing_settings set checkout_open = false, updated_at = now();`
Leave the webhook running.

## Looking after it

```sql
select received_at, environment, event_type, object_id, status, attempts, detail
from public.square_webhook_events
where status in ('received', 'review', 'failed') order by received_at desc;
```

`review` means a person should look: a payment of the wrong amount, or a second payment for one
checkout. Square retries `failed` events for 24 hours. After that, "Check again" on the Plan page
re-reads the student's own subscription from Square.

Deleting a user deletes their billing rows but does not cancel anything at Square. Cancel their
subscription first.

If Square deactivates a subscription, the student may buy a new one. Do not also resume the old one
in Square, or they will pay twice.
