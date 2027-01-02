// Tells the Plan page what to show. Read-only for the student. With { refresh: true } it also
// asks Square directly, which covers a webhook that was delayed or never arrived.
import { blocksNewCheckout, type Context, inspectCheckout, refresh } from "../_shared/billing.ts";
import { loadSquareConfig, type SquareConfig } from "../_shared/config.ts";
import { adminClient, type Deps, endpoint, requireUser, siteMayBill } from "../_shared/http.ts";
import { squareClient } from "../_shared/square.ts";
import { createStore, type Row, type Store } from "../_shared/store.ts";

const REFRESH_EVERY = 30_000;

export function describe(row: Row | null, now: Date): string {
  if (!row) return "none";
  if (row.status === "PENDING") {
    return row.initial_payment_verified ? "confirming" : row.payment_status === "REVIEW" ? "review" : row.checkout_state === "open" ? "checkout_open" : "none";
  }
  if (row.status === "ACTIVE") {
    if (!row.current_period_end || Date.parse(row.current_period_end) + 86_400_000 <= now.getTime()) return "past_due";
    return row.cancel_at ? "ending" : "active";
  }
  return row.status.toLowerCase();
}

/** The row that matters most: a running subscription, then a payment in progress, then the newest. */
const pick = (rows: Row[]) =>
  rows.find((r) => r.square_subscription_id && blocksNewCheckout(r)) ?? rows.find(blocksNewCheckout) ??
    rows.find((r) => r.checkout_state === "open") ?? rows.find((r) => r.checkout_state !== "closed") ?? null;

async function reconcile(ctx: Context, row: Row) {
  const last = row.last_synced_at ? Date.parse(row.last_synced_at) : 0;
  if (ctx.now().getTime() - last < REFRESH_EVERY) return;
  if (row.initial_payment_verified) await refresh(ctx, row.id);
  else if (row.checkout_state === "open") {
    // Claiming the slot first keeps repeated taps from turning into repeated Square calls.
    if (await ctx.store.update(row, { last_synced_at: ctx.now().toISOString() })) await inspectCheckout(ctx, row);
  }
}

export const createHandler = (deps: Deps) =>
  endpoint("billing-status", async (req) => {
    const { client, user } = await requireUser(req, deps);
    const now = deps.now ?? (() => new Date());

    let config: SquareConfig | null = null, store: Store | null = null, row: Row | null = null, refreshed = true;
    try {
      config = loadSquareConfig(deps.env);
    } catch (e) {
      console.warn("Billing is not configured:", e instanceof Error ? e.message : "unknown");
    }
    const rightSite = Boolean(config) && siteMayBill(req.headers.get("Origin"));
    if (config && rightSite) {
      store = createStore(adminClient(deps), config.environment);
      row = pick(await store.rowsBy("user_id", user.id));
      if (row && (await req.json().catch(() => null))?.refresh === true) {
        try {
          await reconcile({ config, store, square: squareClient(config, deps.fetch), now }, row);
        } catch (e) {
          refreshed = false;
          console.error("Refresh failed:", e instanceof Error ? e.message : "unknown");
        }
        row = pick(await store.rowsBy("user_id", user.id));
      }
    }
    // The same database rule that guards the paid features, so the page can never disagree with it.
    const premium = await client.rpc("has_student_plus");
    if (premium.error) throw new Error(`has_student_plus: ${premium.error.message}`);

    const open = Boolean(store) && await store!.salesOpen();
    const state = describe(row, now());
    return {
      premium: premium.data === true,
      state,
      plan: row && state !== "none" ? row.plan_name : null,
      period_end: row?.current_period_end ?? null,
      cancel_at: row?.cancel_at ?? null,
      can_checkout: open && !(row && blocksNewCheckout(row)) && state !== "review",
      can_cancel: Boolean(row && blocksNewCheckout(row) === "subscribed" && !row.cancel_at),
      refreshed,
    };
  });
