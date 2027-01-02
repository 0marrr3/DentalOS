// Opens a Square checkout for the signed-in student. It never grants access: only a payment
// that square-webhook has verified with Square does that.
// deno-lint-ignore-file no-explicit-any
import { blocksNewCheckout, type Context, inspectCheckout } from "../_shared/billing.ts";
import { CURRENCY, loadSquareConfig, type Plan, PLANS } from "../_shared/config.ts";
import { adminClient, type Deps, endpoint, HttpError, requireUser, siteMayBill } from "../_shared/http.ts";
import { isNotFound, squareClient, SquareError } from "../_shared/square.ts";
import { createStore, type Row } from "../_shared/store.ts";

const ABANDONED = 10 * 60_000;
const REASONS = {
  subscribed: "You already have a Student Plus subscription. Manage it on this page instead of buying another.",
  confirming: "Your payment has reached Square and is being confirmed. There is no need to pay again.",
};

const removeLink = async ({ square }: Context, linkId: string) => {
  try {
    await square.deleteLink(linkId);
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
};

async function createLink(ctx: Context, row: Row): Promise<{ id: string; orderId: string; url: string }> {
  const { square, config } = ctx, plan = PLANS[row.plan_name];
  const request = {
    // The row's own ID: two clicks that race each other get the same link back from Square.
    idempotency_key: row.id,
    quick_pay: {
      name: `DentalOS ${plan.name}`,
      price_money: { amount: plan.amount, currency: CURRENCY },
      location_id: config.locationId,
    },
    checkout_options: {
      subscription_plan_id: row.square_plan_variation_id, // Square's name for it; it takes the variation ID
      redirect_url: row.checkout_return_url,
      allow_tipping: false,
    },
    payment_note: `DentalOS checkout: ${row.id}`,
    description: plan.name,
  };
  let data: any;
  try {
    data = await square.createLink({ ...request, pre_populated_data: { buyer_email: row.account_email } });
  } catch (e) {
    // Prefilling the email only saves typing, so an address Square dislikes must not block checkout.
    if (!(e instanceof SquareError) || !e.codes.some((c) => c.startsWith("INVALID_EMAIL_ADDRESS"))) throw e;
    data = await square.createLink({ ...request, idempotency_key: `${row.id}-no-email` });
  }
  const link = data.payment_link;
  if (!link?.id || !link.order_id) throw new Error("Square returned an incomplete payment link");
  const total = data.related_resources?.orders?.find((o: any) => o.id === link.order_id)?.total_money;
  const wrongTotal = total && (Number(total.amount) !== plan.amount || total.currency !== CURRENCY);
  if (wrongTotal || !config.checkoutUrl.test(link.url ?? "")) {
    await removeLink(ctx, link.id);
    throw new Error(wrongTotal ? "Square's total does not match the plan price" : "Square returned an unexpected checkout address");
  }
  return { id: link.id, orderId: link.order_id, url: link.url };
}

/** One usable checkout link per student: reuse it, replace it, or refuse, but never leave two payable. */
async function checkoutUrl(ctx: Context, user: { id: string; email: string }, plan: Plan, returnUrl: string): Promise<string> {
  const { store, config } = ctx;
  for (let attempt = 0; attempt < 4; attempt++) {
    const rows = await store.rowsBy("user_id", user.id);
    const blocked = rows.map(blocksNewCheckout).find(Boolean);
    if (blocked) throw new HttpError(409, REASONS[blocked], blocked);

    let row = rows.find((r) => r.checkout_state === "open" || r.checkout_state === "creating") ?? null;
    if (row?.checkout_state === "open") {
      const state = await inspectCheckout(ctx, row);
      if (state === "paid") throw new HttpError(409, REASONS.confirming, "confirming");
      if (state === "payable" && row.plan_name === plan) return row.checkout_url!;
      if (state === "payable") await removeLink(ctx, row.square_payment_link_id!);
      await store.update(row, { checkout_state: "closed" });
      continue;
    }
    if (row) {
      const stale = ctx.now().getTime() - Date.parse(row.created_at) > ABANDONED;
      if (stale || row.plan_name !== plan) {
        // Nobody has been given this link yet: it is only handed out once it is saved as open.
        await store.update(row, { checkout_state: "closed" });
        continue;
      }
    } else {
      row = await store.insertCheckout({
        user_id: user.id,
        account_email: user.email,
        plan_name: plan,
        square_plan_variation_id: config.variations[plan],
        checkout_return_url: returnUrl,
      });
      if (!row) continue; // another tab got there first
    }

    const link = await createLink(ctx, row);
    const saved = await store.update(row, {
      checkout_state: "open",
      square_payment_link_id: link.id,
      square_order_id: link.orderId,
      checkout_url: link.url,
    });
    if (saved) return link.url;
    // Changed underneath us: either a twin request saved this same link, or the checkout was replaced.
    const current = await store.rowBy("id", row.id);
    if (current?.square_payment_link_id !== link.id) await removeLink(ctx, link.id);
  }
  throw new HttpError(409, "Another checkout is already opening. Wait a moment and try again.", "busy");
}

export const createHandler = (deps: Deps) =>
  endpoint("square-create-checkout", async (req) => {
    const config = loadSquareConfig(deps.env);
    const origin = req.headers.get("Origin");
    if (!siteMayBill(origin)) {
      throw new HttpError(403, "Checkout is not available on this version of DentalOS.", "wrong_site");
    }
    const { user } = await requireUser(req, deps);
    const plan = (await req.json().catch(() => null))?.plan;
    if (typeof plan !== "string" || !Object.hasOwn(PLANS, plan)) {
      throw new HttpError(400, "Choose either the monthly or annual plan.", "bad_plan");
    }

    const store = createStore(adminClient(deps), config.environment);
    // Never take a payment that would not unlock anything.
    if (!await store.salesOpen()) {
      console.warn("Checkout refused: sales are switched off in billing_settings");
      throw new HttpError(503, "Student Plus is not open yet. Nothing was charged.", "billing_disabled");
    }
    const ctx = { config, store, square: squareClient(config, deps.fetch), now: deps.now ?? (() => new Date()) };
    try {
      return {
        checkout_url: await checkoutUrl(ctx, user, plan as Plan, `${origin}/#plan`),
        environment: config.environment,
        amount_minor_units: PLANS[plan as Plan].amount,
        currency: CURRENCY,
      };
    } catch (e) {
      if (!(e instanceof SquareError)) throw e;
      console.error("Checkout failed:", e.message);
      throw new HttpError(502, "Square could not open a checkout page. Nothing was charged.", "square_error");
    }
  });
