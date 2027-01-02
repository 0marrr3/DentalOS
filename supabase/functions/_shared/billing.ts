// What a subscription row should say, worked out from what Square says right now.
//
// Webhooks arrive late, twice and out of order, so an event is only a hint about *what* to look
// at. The state itself is always fetched fresh from Square and written under an optimistic lock.
// deno-lint-ignore-file no-explicit-any
import { CURRENCY, type Plan, PLANS, type SquareConfig } from "./config.ts";
import { isNotFound, type Square } from "./square.ts";
import type { Row, Store } from "./store.ts";

export type Context = { config: SquareConfig; square: Square; store: Store; now: () => Date };
export type Outcome = { status: "processed" | "ignored" | "review"; detail: string | null; row?: Row };

const processed = (row?: Row): Outcome => ({ status: "processed", detail: null, row });
const ignored = (detail: string): Outcome => ({ status: "ignored", detail });
const review = (detail: string, row?: Row): Outcome => ({ status: "review", detail, row });

const DAY = 86_400_000;
const upper = (x: unknown) => String(x ?? "").toUpperCase();

// ---------- pure rules ----------

/** A finished payment for exactly this plan, in AUD, taken at our location. */
export function paymentMatches(payment: any, plan: Plan, locationId: string): boolean {
  const right = (m: any) => Number(m?.amount) === PLANS[plan].amount && m?.currency === CURRENCY;
  return upper(payment?.status) === "COMPLETED" && payment.location_id === locationId &&
    right(payment.amount_money) && (!payment.total_money || right(payment.total_money));
}

/** The order behind a payment: ours, not withdrawn, and for exactly this plan's price. */
export function orderMatches(order: any, plan: Plan, locationId: string): boolean {
  return Boolean(order) && upper(order.state) !== "CANCELED" && order.location_id === locationId &&
    Number(order.total_money?.amount) === PLANS[plan].amount && order.total_money?.currency === CURRENCY;
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
}

const midnight = (date: string) => new Date(`${date}T00:00:00Z`);

/** Open and lost disputes take the money back; a won dispute or closed inquiry does not. */
const disputeBlocks = (state: string) => !["WON", "INQUIRY_CLOSED"].includes(state);

export function deriveStatus(row: Row): string {
  if (!row.initial_payment_verified) return ["FAILED", "CANCELED"].includes(row.payment_status ?? "") ? "FAILED" : "PENDING";
  const sub = row.square_subscription_status;
  if (sub === "CANCELED" || sub === "COMPLETED") return "CANCELED";
  if (sub === "DEACTIVATED" || sub === "PAUSED") return sub;
  const disputed = Object.values(row.disputes).some((d) => d.payment_id === row.funding_payment_id && disputeBlocks(d.state));
  if (disputed) return "DISPUTED";
  if (row.funding_refunded_amount >= PLANS[row.plan_name].amount) return "REFUNDED";
  if (sub !== "ACTIVE") return "PENDING";
  if (row.latest_invoice_charge_failed || ["FAILED", "CANCELED"].includes(row.latest_invoice_status ?? "")) return "PAST_DUE";
  return "ACTIVE";
}

/** Square would keep charging for this row, or its payment is still being matched up. */
export function blocksNewCheckout(row: Row): "subscribed" | "confirming" | null {
  if (row.square_subscription_id) {
    return ["ACTIVE", "PENDING", "PAUSED"].includes(row.square_subscription_status ?? "") ? "subscribed" : null;
  }
  return row.checkout_state === "paid" && row.initial_payment_verified && row.status !== "REFUNDED" ? "confirming" : null;
}

// ---------- writing ----------

/** Re-reads the row and redoes the work whenever another request changed it in the meantime. */
async function withRow(ctx: Context, id: string, work: (row: Row) => Promise<Partial<Row> | null>): Promise<Row> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await ctx.store.rowBy("id", id);
    if (!row) throw new Error("Subscription row disappeared");
    const patch = await work(row);
    if (!patch) return row;
    const saved = await ctx.store.update(row, { ...patch, status: deriveStatus({ ...row, ...patch }) });
    if (saved) return saved;
  }
  throw new Error("Subscription row kept changing");
}

// ---------- payments ----------

/** Our own checkout reference, set by the server on the payment link. Never an email address. */
const checkoutRef = (note: unknown) => /DentalOS checkout: ([0-9a-f-]{36})/i.exec(String(note ?? ""))?.[1]?.toLowerCase();

async function rowForPayment({ store }: Context, payment: any): Promise<Row | null> {
  return await store.rowBy("square_payment_id", payment.id) ??
    await store.rowBy("funding_payment_id", payment.id) ??
    await store.rowBy("square_order_id", payment.order_id) ??
    await store.rowBy("id", checkoutRef(payment.note));
}

export async function applyPayment(ctx: Context, paymentId: string): Promise<Outcome> {
  const payment = await ctx.square.payment(paymentId);
  const match = await rowForPayment(ctx, payment);
  if (!match) return ignored("payment does not belong to a DentalOS checkout");

  if (!match.initial_payment_verified) {
    const state = upper(payment.status);
    if (state === "COMPLETED" && !(paymentMatches(payment, match.plan_name, ctx.config.locationId) && payment.order_id &&
      orderMatches(await ctx.square.order(payment.order_id), match.plan_name, ctx.config.locationId))) {
      await withRow(ctx, match.id, (r) => Promise.resolve(r.initial_payment_verified ? null : { payment_status: "REVIEW" }));
      return review("completed payment has the wrong amount, currency, location or order");
    }
    const row = await withRow(ctx, match.id, (r) =>
      Promise.resolve(
        r.initial_payment_verified ? null : state !== "COMPLETED" ? { payment_status: state } : {
          payment_status: state,
          initial_payment_verified: true,
          initial_paid_at: payment.created_at ?? ctx.now().toISOString(),
          square_payment_id: payment.id,
          funding_payment_id: payment.id,
          square_customer_id: payment.customer_id ?? r.square_customer_id,
          checkout_state: "paid",
        },
      ));
    if (!row.initial_payment_verified) return processed(row);
  }
  const row = await refresh(ctx, match.id);
  if (upper(payment.status) === "COMPLETED" && ![row.square_payment_id, row.funding_payment_id].includes(payment.id)) {
    return review("a second payment arrived for a checkout that was already paid", row);
  }
  return processed(row);
}

const isPaidOrder = (order: any) => Boolean(order?.tenders?.length) || upper(order?.state) === "COMPLETED";
const tenderPayments = (order: any): string[] => (order?.tenders ?? []).map((t: any) => t.payment_id ?? t.id).filter(Boolean);

/** Looks at the checkout's order directly, for when someone paid and the webhook has not arrived. */
export async function inspectCheckout(ctx: Context, row: Row): Promise<"payable" | "paid" | "gone"> {
  if (!row.square_order_id) return "gone";
  let order: any;
  try {
    order = await ctx.square.order(row.square_order_id);
  } catch (e) {
    if (isNotFound(e)) return "gone";
    throw e;
  }
  if (isPaidOrder(order)) {
    for (const id of tenderPayments(order)) await applyPayment(ctx, id);
    return "paid";
  }
  return upper(order.state) === "CANCELED" ? "gone" : "payable";
}

// ---------- linking a paid checkout to its Square subscription ----------

/** True when one of the subscription's invoices was settled by this checkout's own order or payment. */
async function sharesPayment({ square }: Context, row: Row, subscription: any): Promise<boolean> {
  const first = subscription.invoice_ids?.at(-1);
  if (!first) return false;
  const { order_id } = await square.invoice(first);
  if (!order_id) return false;
  return order_id === row.square_order_id || tenderPayments(await square.order(order_id)).includes(row.square_payment_id!);
}

/**
 * Square gives no direct link from a checkout to the subscription it creates, only the customer.
 * A customer can hold older subscriptions, or be shared by two students, so a candidate must be
 * the right plan, created by this checkout, and not already taken. If that leaves any doubt, the
 * payment itself has to match; otherwise nothing is linked and nobody gets access.
 */
async function findSubscription(ctx: Context, row: Row, customerId: string): Promise<any | null> {
  const paid = Date.parse(row.initial_paid_at!), started = Date.parse(row.created_at) - 5 * 60_000;
  const candidates: any[] = [];
  for (const s of await ctx.square.subscriptionsOf(customerId)) {
    const created = Date.parse(s.created_at);
    if (s.plan_variation_id === row.square_plan_variation_id && created >= started && created <= paid + DAY &&
      !(await ctx.store.rowBy("square_subscription_id", s.id))) candidates.push(s);
  }
  const rivals = (await ctx.store.rowsBy("square_customer_id", customerId)).filter((r) =>
    r.id !== row.id && r.initial_payment_verified && !r.square_subscription_id &&
    r.square_plan_variation_id === row.square_plan_variation_id);
  if (candidates.length === 1 && !rivals.length) return candidates[0];
  const proven: any[] = [];
  for (const s of candidates) if (await sharesPayment(ctx, row, s)) proven.push(s);
  if (proven.length === 1) return proven[0];
  if (candidates.length) console.error(`Checkout ${row.id}: ${candidates.length} possible subscriptions, none certain`);
  return null;
}

// ---------- subscription state ----------

const PAID = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"];

/** Brings a paid row up to date with Square: link, status, billing period, refunds. */
export async function refresh(
  ctx: Context,
  rowId: string,
  { failedInvoiceId, provenSubscriptionId }: { failedInvoiceId?: string; provenSubscriptionId?: string } = {},
): Promise<Row> {
  const { square, config } = ctx;
  return await withRow(ctx, rowId, async (row) => {
    if (!row.initial_payment_verified) return null;
    const patch: Partial<Row> = { last_synced_at: ctx.now().toISOString() };
    let funding = await square.payment(row.funding_payment_id ?? row.square_payment_id!);

    let sub: any = null;
    const linked = row.square_subscription_id ?? provenSubscriptionId;
    if (linked) {
      sub = await square.subscription(linked);
    } else {
      const customerId = row.square_customer_id ?? funding.customer_id ??
        (funding.order_id ? (await square.order(funding.order_id)).customer_id : null);
      if (customerId) {
        patch.square_customer_id = customerId;
        sub = await findSubscription(ctx, row, customerId);
      }
    }

    if (sub) {
      const { months } = PLANS[row.plan_name];
      patch.square_subscription_id = sub.id;
      patch.square_customer_id = sub.customer_id ?? row.square_customer_id;
      patch.square_subscription_status = upper(sub.status);
      patch.cancel_at = sub.canceled_date ?? null;

      // Newest first. A draft or scheduled invoice is for a future period, so it changes nothing yet.
      let latest: any = null;
      for (const id of sub.invoice_ids ?? []) {
        const invoice = await square.invoice(id);
        if (["DRAFT", "SCHEDULED"].includes(upper(invoice.status))) continue;
        latest = { ...invoice, status: upper(invoice.status) };
        break;
      }
      patch.latest_invoice_id = latest?.id ?? null;
      patch.latest_invoice_status = latest?.status ?? null;
      patch.latest_invoice_charge_failed = Boolean(latest) && !PAID.includes(latest.status) &&
        (failedInvoiceId === latest.id || (row.latest_invoice_id === latest.id && row.latest_invoice_charge_failed));

      // The paid-for period only moves forward when a real payment for it is found. Square moves
      // charged_through_date as soon as it *sends* an invoice, so on its own that proves nothing.
      if (latest && PAID.includes(latest.status) && latest.order_id) {
        for (const id of tenderPayments(await square.order(latest.order_id))) {
          const payment = await square.payment(id);
          if (!paymentMatches(payment, row.plan_name, config.locationId)) {
            console.error(`Invoice ${latest.id}: payment does not match the plan price`);
            continue;
          }
          funding = payment;
          patch.funding_payment_id = payment.id;
          if (sub.charged_through_date) {
            const through = midnight(sub.charged_through_date);
            patch.current_period_end = new Date(through.getTime() + DAY).toISOString(); // that day is included
            patch.current_period_start = addMonths(through, -months).toISOString();
          }
        }
      }
      if (!patch.current_period_end && !row.current_period_end && sub.start_date) {
        // The checkout payment covers exactly the first period.
        patch.current_period_start = midnight(sub.start_date).toISOString();
        patch.current_period_end = addMonths(midnight(sub.start_date), months).toISOString();
      }
    }
    patch.funding_refunded_amount = Number(funding.refunded_money?.amount ?? 0);
    return patch;
  });
}

export async function applySubscription(ctx: Context, subscriptionId: string, failedInvoiceId?: string): Promise<Outcome> {
  const known = await ctx.store.rowBy("square_subscription_id", subscriptionId);
  if (known) return processed(await refresh(ctx, known.id, { failedInvoiceId }));

  const sub = await ctx.square.subscription(subscriptionId);
  if (!Object.values(ctx.config.variations).includes(sub.plan_variation_id)) return ignored("not a DentalOS plan");

  const unlinked = (r: Row) =>
    r.initial_payment_verified && !r.square_subscription_id && r.square_plan_variation_id === sub.plan_variation_id;
  // Its first invoice being for our own checkout order is proof, even if the payment named no customer.
  const firstInvoice = sub.invoice_ids?.at(-1);
  if (firstInvoice) {
    const row = await ctx.store.rowBy("square_order_id", (await ctx.square.invoice(firstInvoice)).order_id);
    if (row && unlinked(row)) {
      return processed(await refresh(ctx, row.id, { failedInvoiceId, provenSubscriptionId: subscriptionId }));
    }
  }
  const sameCustomer = sub.customer_id ? await ctx.store.rowsBy("square_customer_id", sub.customer_id) : [];
  for (const row of sameCustomer.filter(unlinked)) {
    const saved = await refresh(ctx, row.id, { failedInvoiceId });
    if (saved.square_subscription_id === subscriptionId) return processed(saved);
  }
  // Normal when this beats the payment event: processing the payment looks for the subscription itself.
  return ignored("no verified checkout for this subscription yet");
}

export async function applyInvoice(ctx: Context, invoiceId: string, chargeFailed: boolean): Promise<Outcome> {
  const invoice = await ctx.square.invoice(invoiceId);
  if (!invoice.subscription_id) return ignored("not a subscription invoice");
  return await applySubscription(ctx, invoice.subscription_id, chargeFailed ? invoice.id : undefined);
}

export async function applyDispute(ctx: Context, disputeId: string): Promise<Outcome> {
  const row = await (async () => {
    const payment = (await ctx.square.dispute(disputeId)).disputed_payment?.payment_id;
    return payment ? await rowForPayment(ctx, await ctx.square.payment(payment)) : null;
  })();
  if (!row) return ignored("disputed payment does not fund a DentalOS subscription");
  return processed(await withRow(ctx, row.id, async (r) => {
    const dispute = await ctx.square.dispute(disputeId); // fetched after the row, so a stale copy cannot win
    return {
      disputes: { ...r.disputes, [disputeId]: { state: upper(dispute.state), payment_id: dispute.disputed_payment.payment_id } },
    };
  }));
}
