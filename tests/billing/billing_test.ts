// Run: deno test -A --no-lock tests/billing
// deno-lint-ignore-file no-explicit-any
import { assert, assertEquals, assertMatch, assertNotEquals, assertRejects } from "jsr:@std/assert@1";
import { ConfigError, loadSquareConfig } from "../../supabase/functions/_shared/config.ts";
import { addMonths } from "../../supabase/functions/_shared/billing.ts";
import { EVENTS, squareSignature } from "../../supabase/functions/square-webhook/handler.ts";
import { createHandler as readiness } from "../../supabase/functions/square-setup-plans/handler.ts";
import { ALICE, ANNUAL, BOB, LIVE, MERCHANT, MONTHLY, PREVIEW, PRODUCTION, SANDBOX_MONTHLY, WEBHOOK_URL, world } from "./harness.ts";

type World = Awaited<ReturnType<typeof world>>;
const test = (name: string, run: (w: World) => Promise<void>, env = PRODUCTION) =>
  Deno.test({
    name, sanitizeOps: false, sanitizeResources: false,
    fn: async () => {
      const w = await world(env);
      try {
        await run(w);
      } finally {
        await w.close();
      }
    },
  });
const ok = async (w: World, type: string, object: any, o = {}) => {
  const r = await w.send(type, object, o);
  assertEquals(r.code, 200, JSON.stringify(r.body));
  return r.body.status;
};

// ---------- configuration ----------
Deno.test("only the production setup loads, and anything missing or from elsewhere is refused", () => {
  const load = (env: Record<string, string>) => loadSquareConfig((n) => env[n]);
  const c = load(PRODUCTION);
  assertEquals([c.api, c.environment, c.variations.monthly, c.variations.annual, c.webhookUrl, c.merchantId],
    ["https://connect.squareup.com", "production", MONTHLY, ANNUAL, WEBHOOK_URL, MERCHANT]);
  assertEquals(load({ ...PRODUCTION, SQUARE_LOCATION_ID: " LX8E0SWQ0YN3K\n" }).locationId, "LX8E0SWQ0YN3K");
  for (const change of [{ SQUARE_ACCESS_TOKEN: "" }, { SQUARE_LOCATION_ID: "" }, { SQUARE_WEBHOOK_SIGNATURE_KEY: " " }, { SQUARE_LOCATION_ID: "SANDBOXLOC" }] as Record<string, string>[]) {
    let e: unknown;
    try { load({ ...PRODUCTION, ...change }); } catch (x) { e = x; }
    assert(e instanceof ConfigError, JSON.stringify(change));
    assert(!e.message.includes("test-token") && !e.message.includes("test-key"));
  }
});

Deno.test("no function contains a Sandbox address or plan", async () => {
  const root = new URL("../../supabase/functions/", import.meta.url);
  for (const dir of Deno.readDirSync(root)) {
    for (const f of Deno.readDirSync(new URL(`${dir.name}/`, root))) {
      const text = await Deno.readTextFile(new URL(`${dir.name}/${f.name}`, root));
      assert(!/squareupsandbox|sandbox\.square|2JA55XYY|RLPKGCR5/.test(text), `${dir.name}/${f.name}`);
    }
  }
});

Deno.test("signature matches the worked example in Square's documentation", async () => {
  assertEquals(await squareSignature("asdf1234", "https://example.com/webhook", '{"hello":"world"}'), "2kRE5qRU2tR+tBGlDwMEw2avJ7QM4ikPYD/PJ3bd9Og=");
});

Deno.test("month arithmetic stays inside short months", () => {
  assertEquals(addMonths(new Date("2027-01-31T00:00:00Z"), 1).toISOString().slice(0, 10), "2027-02-28");
  assertEquals(addMonths(new Date("2028-02-29T00:00:00Z"), 12).toISOString().slice(0, 10), "2029-02-28");
});

Deno.test("documented webhook events are exactly the handled ones", async () => {
  const doc = await Deno.readTextFile(new URL("../../docs/square-billing.md", import.meta.url));
  const block = doc.split("<!-- events:start -->")[1].split("<!-- events:end -->")[0];
  assertEquals([...block.matchAll(/^- `([a-z_.]+)`/gm)].map((m) => m[1]).sort(), Object.keys(EVENTS).sort());
});

// ---------- who may open a checkout ----------
test("sales start closed, and both switches are needed to open them", async (w) => {
  await w.sql("delete from billing_settings");
  await w.sql("insert into billing_settings default values");
  for (const set of ["entitlement_environment = 'none'", "entitlement_environment = 'production', checkout_open = false"]) {
    await w.sql(`update billing_settings set ${set}`);
    const r = await w.checkout(ALICE, { plan: "monthly" });
    assertEquals([r.code, r.body.code], [503, "billing_disabled"]);
    assertEquals((await w.status(ALICE)).body.can_checkout, false);
  }
  assertEquals(w.square.calls, []);
  await assertRejects(() => w.sql("update billing_settings set entitlement_environment = 'none', checkout_open = true"));
  await assertRejects(() => w.sql("update billing_settings set entitlement_environment = 'sandbox'"));
});

test("with a secret missing, nobody can pay and the page says so", async (w) => {
  for (const name of ["SQUARE_ACCESS_TOKEN", "SQUARE_LOCATION_ID", "SQUARE_WEBHOOK_SIGNATURE_KEY"]) {
    const value = w.settings[name];
    w.settings[name] = "";
    const r = await w.checkout(ALICE, { plan: "monthly" });
    assertEquals([r.code, r.body.code], [503, "not_configured"]);
    const s = await w.status(ALICE);
    assertEquals([s.code, s.body.can_checkout, s.body.premium], [200, false, false]);
    w.settings[name] = value;
  }
  assertEquals(w.square.calls, []);
});

test("previews and other sites cannot start a production checkout", async (w) => {
  for (const origin of [PREVIEW, "https://main--dentalos-06i0.netlify.app", "https://evil.test", `${LIVE}.evil.test`, "http://dentalos-06i0.netlify.app", null]) {
    const r = await w.checkout(ALICE, { plan: "monthly" }, origin);
    assertEquals([r.code, r.body.code], [403, "wrong_site"], String(origin));
    assertEquals((await w.cancel(ALICE, {}, origin)).code, 403);
  }
  assertEquals(w.square.calls, []);
  assertEquals((await w.rows()).length, 0);
  assertEquals((await w.status(ALICE, {}, PREVIEW)).body.can_checkout, false);
  assertEquals((await w.checkout(ALICE, { plan: "monthly" }, "https://evil.test")).headers.get("Access-Control-Allow-Origin"), null);
});

test("checkout needs a signed-in student and a real plan", async (w) => {
  assertEquals((await w.checkout(null, { plan: "monthly" })).code, 401);
  for (const plan of ["weekly", "constructor", 5, null]) assertEquals((await w.checkout(ALICE, { plan })).code, 400);
});

test("opening a checkout, or coming back from one, grants nothing", async (w) => {
  const r = await w.checkout(ALICE, { plan: "annual" });
  const sent = w.square.links[w.linkOf(r)].body;
  assertEquals(sent.quick_pay.price_money, { amount: 4500, currency: "AUD" });
  assertEquals(sent.checkout_options.subscription_plan_id, ANNUAL);
  assertEquals(await w.premium(), false);
  const s = await w.status(ALICE, { refresh: true });
  assertEquals([s.body.state, s.body.premium], ["checkout_open", false]);
});

// ---------- duplicate checkouts ----------
test("repeated and simultaneous clicks share one payment link", async (w) => {
  const many = await Promise.all(Array.from({ length: 5 }, () => w.checkout(ALICE, { plan: "monthly" })));
  const urls = new Set(many.filter((r) => r.code === 200).map((r) => r.body.checkout_url));
  assertEquals(urls.size, 1);
  assertEquals((await w.checkout(ALICE, { plan: "monthly" })).body.checkout_url, [...urls][0]);
  assertEquals(Object.keys(w.square.links).length, 1);
  assertEquals((await w.rows()).length, 1);
});

test("switching plan withdraws the first link", async (w) => {
  const first = w.linkOf(await w.checkout(ALICE, { plan: "monthly" }));
  const second = w.linkOf(await w.checkout(ALICE, { plan: "annual" }));
  assertNotEquals(first, second);
  assertEquals(Object.keys(w.square.links), [second]);
});

test("paying and returning before the webhook does not offer a second payment", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  for (const plan of ["monthly", "annual"]) {
    const r = await w.checkout(ALICE, { plan });
    assertEquals([r.code, r.body.code], [409, "confirming"]);
  }
  assertEquals((await w.rows())[0].square_payment_id, pay.id);
});

test("an active subscriber cannot buy twice", async (w) => {
  await w.subscribed();
  const r = await w.checkout(ALICE, { plan: "annual" });
  assertEquals([r.code, r.body.code], [409, "subscribed"]);
});

test("a Square outage during checkout can be retried", async (w) => {
  w.square.down = true;
  assertEquals((await w.checkout(ALICE, { plan: "monthly" })).code, 502);
  w.square.down = false;
  assertEquals((await w.checkout(ALICE, { plan: "monthly" })).code, 200);
  assertEquals((await w.rows()).length, 1);
});

test("a checkout abandoned halfway is replaced, and a withdrawn link is not reused", async (w) => {
  w.square.down = true;
  await w.checkout(ALICE, { plan: "monthly" });
  w.square.down = false;
  w.travel(1);
  const link = w.linkOf(await w.checkout(ALICE, { plan: "monthly" }));
  assertEquals((await w.rows()).map((r: any) => r.checkout_state).sort(), ["closed", "open"]);
  w.square.orders[w.square.links[link].order_id].state = "CANCELED";
  assertNotEquals(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })), link);
});

// ---------- first payment ----------
test("a successful payment unlocks Student Plus despite a different email", async (w) => {
  const { payment, sub } = await w.subscribed();
  assertNotEquals(payment.buyer_email_address, "alice@uni.edu");
  const [row] = await w.rows();
  assertEquals([row.status, row.environment, row.square_subscription_id, row.square_payment_id], ["ACTIVE", "production", sub.id, payment.id]);
  assertEquals(await w.premium(), true);
  assertEquals(await w.premium(BOB), false);
  const through = new Date(`${sub.charged_through_date}T00:00:00Z`).getTime();
  assertEquals(new Date(row.current_period_end).getTime(), through + 86_400_000);
  assert(new Date(row.current_period_start) < new Date(row.current_period_end));
});

test("payment alone, without a subscription, is not enough", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  await ok(w, "payment.updated", pay);
  assertEquals((await w.status(ALICE)).body.state, "confirming");
  assertEquals(await w.premium(), false);
});

test("subscription event before the payment event still links", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  const sub = w.square.subscribe(pay);
  assertEquals(await ok(w, "subscription.created", sub), "ignored");
  assertEquals(await w.premium(), false);
  await ok(w, "payment.updated", pay);
  assertEquals(await w.premium(), true);
});

test("a subscription created later links even when the payment had no customer", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })), { customer: null });
  await ok(w, "payment.updated", pay);
  const sub = w.square.subscribe(pay, { customer: "late-customer" });
  await ok(w, "subscription.created", sub);
  assertEquals(await w.premium(), true);
});

test("a subscription without an invoice runs for one period only", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  const sub = w.square.subscribe(pay, { invoice: false });
  await ok(w, "payment.updated", pay);
  assertEquals(new Date((await w.rows())[0].current_period_end).toISOString(), addMonths(new Date(`${sub.start_date}T00:00:00Z`), 1).toISOString());
  assertEquals(await w.premium(), true);
});

test("a failed payment unlocks nothing, and a later success on the same link does", async (w) => {
  const link = w.linkOf(await w.checkout(ALICE, { plan: "monthly" }));
  const failed = w.square.pay(link, { status: "FAILED" });
  await ok(w, "payment.updated", failed);
  assertEquals((await w.status(ALICE)).body.state, "failed");
  assertEquals(await w.premium(), false);
  const good = w.square.pay(link);
  w.square.subscribe(good);
  await ok(w, "payment.updated", good);
  assertEquals(await w.premium(), true);
  await ok(w, "payment.updated", failed); // arrives late
  assertEquals(await w.premium(), true);
});

for (const [what, o] of Object.entries({ amount: { amount: 100 }, currency: { currency: "USD" } })) {
  test(`a payment with the wrong ${what} is held for review`, async (w) => {
    const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })), o);
    w.square.subscribe(pay, { variation: MONTHLY });
    assertEquals(await ok(w, "payment.updated", pay), "review");
    assertEquals(await w.premium(), false);
    const s = (await w.status(ALICE)).body;
    assertEquals([s.state, s.can_checkout], ["review", false]);
  });
}

test("the event body is never trusted over Square itself", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })), { status: "FAILED" });
  w.square.subscribe(pay);
  await ok(w, "payment.updated", { ...pay, status: "COMPLETED" });
  assertEquals(await w.premium(), false);
});

test("payments for anything else in the Square account are ignored", async (w) => {
  const other = { id: "shop-1", status: "COMPLETED", amount_money: { amount: 500, currency: "AUD" }, order_id: "shop-order", customer_id: "x", note: "coffee" };
  w.square.payments["shop-1"] = other;
  assertEquals(await ok(w, "payment.updated", other), "ignored");
});

test("two students sharing one Square customer each get their own subscription", async (w) => {
  const a = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  const b = w.square.pay(w.linkOf(await w.checkout(BOB, { plan: "monthly" })));
  const subA = w.square.subscribe(a), subB = w.square.subscribe(b);
  await ok(w, "payment.updated", a);
  await ok(w, "payment.updated", b);
  await ok(w, "subscription.created", subB);
  await ok(w, "subscription.created", subA);
  assertEquals((await w.rows(ALICE))[0].square_subscription_id, subA.id);
  assertEquals((await w.rows(BOB))[0].square_subscription_id, subB.id);
});

test("when Square cannot say whose subscription it is, nobody is given it", async (w) => {
  const a = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  const b = w.square.pay(w.linkOf(await w.checkout(BOB, { plan: "monthly" })));
  await ok(w, "payment.updated", a);
  await ok(w, "payment.updated", b);
  await ok(w, "subscription.created", w.square.subscribe(a, { invoice: false }));
  for (const user of [ALICE, BOB]) {
    assertEquals([await w.premium(user), (await w.status(user)).body.state], [false, "confirming"]);
    assertEquals((await w.checkout(user, { plan: "monthly" })).code, 409);
  }
});

// ---------- delivery ----------
test("bad signatures and the wrong environment are refused before anything is stored", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  assertEquals((await w.send("payment.updated", pay, { id: "e1", signature: "nope" })).code, 403);
  assertEquals((await w.send("payment.updated", pay, { id: "e1", signature: "" })).code, 403);
  assertEquals((await w.send("payment.updated", pay, { id: "e1", key: "sandbox-key" })).code, 403);
  assertEquals((await w.send("payment.updated", pay, { id: "e1", env: "Sandbox" })).code, 403);
  assertEquals((await w.send("payment.updated", pay, { id: "e1", env: null })).code, 403);
  assertEquals((await w.send("payment.updated", pay, { id: "e1", url: `${WEBHOOK_URL}/` })).code, 403);
  assertEquals((await w.send("payment.updated", pay, { id: "e1", merchant: "SOMEONE-ELSE" })).code, 403);
  assertEquals(await w.event("e1"), undefined);
  w.settings.SQUARE_WEBHOOK_SIGNATURE_KEY = "";
  assertEquals((await w.send("payment.updated", pay, { id: "e1" })).code, 500);
});

test("duplicates are processed once; failures stay retryable", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  w.square.subscribe(pay);
  w.square.down = true;
  assertEquals((await w.send("payment.updated", pay, { id: "e1" })).code, 500);
  let e = await w.event("e1");
  assertEquals([e.status, e.processed_at], ["failed", null]);
  w.square.down = false;
  assertEquals(await ok(w, "payment.updated", pay, { id: "e1" }), "processed");
  e = await w.event("e1");
  assertEquals([e.status, e.attempts, e.environment], ["processed", 2, "production"]);
  const calls = w.square.calls.length;
  assertEquals(await ok(w, "payment.updated", pay, { id: "e1" }), "duplicate");
  assertEquals(w.square.calls.length, calls);
  assertEquals(await w.premium(), true);
});

test("a database failure is reported to Square so it retries", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  await w.sql("revoke update on billing_subscriptions from service_role");
  assertEquals((await w.send("payment.updated", pay, { id: "e1" })).code, 500);
  assertEquals((await w.event("e1")).status, "failed");
});

test("events delivered all at once settle on the right answer", async (w) => {
  const pay = w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" })));
  const sub = w.square.subscribe(pay);
  const results = await Promise.all([
    w.send("payment.created", pay), w.send("payment.updated", pay), w.send("subscription.created", sub),
    w.send("subscription.updated", sub), w.send("invoice.payment_made", w.square.invoices[sub.invoice_ids[0]]),
  ]);
  for (const r of results) assertEquals(r.code, 200);
  assertEquals(await w.premium(), true);
});

// ---------- renewals ----------
test("a paid renewal extends access; sending the invoice alone does not", async (w) => {
  const { sub } = await w.subscribed();
  const before = (await w.rows())[0].current_period_end;
  const invoice = w.square.bill(sub, "2030-03-31");
  await ok(w, "subscription.updated", sub);
  assertEquals((await w.rows())[0].current_period_end.toISOString(), before.toISOString());
  const pay = w.square.settle(invoice);
  await ok(w, "invoice.payment_made", invoice);
  const [row] = await w.rows();
  assertEquals([row.status, row.funding_payment_id, row.current_period_end.toISOString()], ["ACTIVE", pay.id, "2030-04-01T00:00:00.000Z"]);
});

test("a failed renewal locks, and paying it unlocks, in either event order", async (w) => {
  const { sub } = await w.subscribed();
  const invoice = w.square.bill(sub, "2030-03-31");
  await ok(w, "invoice.scheduled_charge_failed", invoice);
  assertEquals((await w.status(ALICE)).body.state, "past_due");
  assertEquals(await w.premium(), false);
  await ok(w, "invoice.updated", invoice);
  assertEquals(await w.premium(), false);
  w.square.settle(invoice);
  await ok(w, "invoice.payment_made", invoice);
  assertEquals(await w.premium(), true);
  await ok(w, "invoice.scheduled_charge_failed", invoice); // late delivery of the earlier failure
  assertEquals(await w.premium(), true);
});

test("a renewal paid at the wrong price does not extend access", async (w) => {
  const { sub } = await w.subscribed();
  const before = (await w.rows())[0].current_period_end.toISOString();
  const invoice = w.square.bill(sub, "2030-03-31");
  w.square.settle(invoice, 1);
  await ok(w, "invoice.payment_made", invoice);
  assertEquals((await w.rows())[0].current_period_end.toISOString(), before);
});

test("access runs out by itself if renewal events never arrive", async (w) => {
  await w.subscribed();
  await w.sql("update billing_subscriptions set current_period_end = now() - interval '23 hours'");
  assertEquals(await w.premium(), true); // one day for a renewal in progress
  await w.sql("update billing_subscriptions set current_period_end = now() - interval '25 hours'");
  assertEquals(await w.premium(), false);
  assertEquals((await w.status(ALICE)).body.state, "past_due");
});

// ---------- cancelling ----------
test("cancelling keeps the paid period, then ends, even with sales closed", async (w) => {
  const { sub } = await w.subscribed();
  await w.sql("update billing_settings set checkout_open = false");
  assertEquals((await w.cancel(BOB)).code, 404);
  const r = await w.cancel(ALICE, { subscription_id: "someone-elses" });
  assertEquals([r.code, r.body.cancel_at], [200, sub.charged_through_date]);
  assertEquals((await w.status(ALICE)).body.state, "ending");
  assertEquals(await w.premium(), true);
  await w.cancel(ALICE); // again: no second request to Square
  assertEquals(w.square.calls.filter((c) => c.endsWith("/cancel")).length, 1);
  sub.status = "CANCELED";
  await ok(w, "subscription.updated", sub);
  assertEquals((await w.status(ALICE)).body.state, "canceled");
  assertEquals(await w.premium(), false);
});

test("a failed cancellation is not reported as done", async (w) => {
  await w.subscribed();
  w.square.down = true;
  assertEquals((await w.cancel(ALICE)).code, 502);
});

test("resubscribing uses a new row; old events cannot revive or break it", async (w) => {
  const old = await w.subscribed();
  old.sub.status = "CANCELED";
  await ok(w, "subscription.updated", old.sub);
  const fresh = await w.subscribed();
  const [now, before] = await w.rows();
  assertEquals([now.status, now.square_subscription_id], ["ACTIVE", fresh.sub.id]);
  assertEquals([before.status, before.square_subscription_id], ["CANCELED", old.sub.id]);
  await ok(w, "subscription.updated", old.sub);
  await ok(w, "payment.updated", old.payment);
  assertEquals((await w.rows()).map((r: any) => r.status), ["ACTIVE", "CANCELED"]);
  assertEquals(await w.premium(), true);
});

test("paused and deactivated subscriptions lock", async (w) => {
  const { sub } = await w.subscribed();
  for (const status of ["PAUSED", "DEACTIVATED"]) {
    sub.status = status;
    await ok(w, "subscription.updated", sub);
    assertEquals((await w.rows())[0].status, status);
    assertEquals(await w.premium(), false);
  }
});

// ---------- refunds and disputes ----------
test("a full refund locks, a partial one does not, and the next paid period unlocks", async (w) => {
  const { payment, sub } = await w.subscribed();
  const refund = { id: "ref-1", payment_id: payment.id };
  await ok(w, "refund.created", refund); // still pending at Square
  assertEquals(await w.premium(), true);
  payment.refunded_money = { amount: 200, currency: "AUD" };
  await ok(w, "refund.updated", refund);
  assertEquals(await w.premium(), true);
  payment.refunded_money = { amount: 500, currency: "AUD" };
  await ok(w, "refund.updated", refund);
  assertEquals([(await w.rows())[0].status, await w.premium()], ["REFUNDED", false]);
  const invoice = w.square.bill(sub, "2030-03-31");
  w.square.settle(invoice);
  await ok(w, "invoice.payment_made", invoice);
  assertEquals(await w.premium(), true);
  await ok(w, "refund.updated", refund);
  assertEquals(await w.premium(), true);
});

test("refunding a renewal locks", async (w) => {
  const { sub } = await w.subscribed();
  const invoice = w.square.bill(sub, "2030-03-31"), pay = w.square.settle(invoice);
  await ok(w, "invoice.payment_made", invoice);
  pay.refunded_money = { amount: 500, currency: "AUD" };
  invoice.status = "REFUNDED";
  await ok(w, "invoice.refunded", invoice);
  assertEquals([(await w.rows())[0].status, await w.premium()], ["REFUNDED", false]);
});

test("a dispute locks until it is won", async (w) => {
  const { payment } = await w.subscribed();
  const dispute = w.square.disputes["dis-1"] = { id: "dis-1", state: "EVIDENCE_REQUIRED", disputed_payment: { payment_id: payment.id } };
  await ok(w, "dispute.created", dispute);
  assertEquals([(await w.rows())[0].status, await w.premium()], ["DISPUTED", false]);
  dispute.state = "WON";
  await ok(w, "dispute.state.updated", dispute);
  assertEquals(await w.premium(), true);
  dispute.state = "LOST";
  await ok(w, "dispute.state.updated", dispute);
  assertEquals(await w.premium(), false);
});

// ---------- missed webhooks ----------
test("'Check again' recovers a payment whose webhook never came", async (w) => {
  w.square.subscribe(w.square.pay(w.linkOf(await w.checkout(ALICE, { plan: "monthly" }))));
  assertEquals((await w.status(ALICE)).body.premium, false);
  const s = (await w.status(ALICE, { refresh: true })).body;
  assertEquals([s.state, s.premium, s.can_checkout, s.can_cancel], ["active", true, false, true]);
});

// ---------- isolation and access ----------
test("a Sandbox subscription never unlocks anything, whatever its row says", async (w) => {
  await w.sql(`insert into billing_subscriptions (user_id, account_email, plan_name, square_plan_variation_id, status, initial_payment_verified, current_period_end)
    values ($1, 'x', 'monthly', $2, 'ACTIVE', true, now() + interval '20 days')`, [ALICE, SANDBOX_MONTHLY]);
  assertEquals(await w.premium(), false);
  assertEquals((await w.status(ALICE)).body.state, "none");
  assertEquals((await w.checkout(ALICE, { plan: "monthly" })).code, 200); // and it does not block a real one
});

test("an annual plan unlocks for a year", async (w) => {
  const { sub } = await w.subscribed(ALICE, "annual");
  const [row] = await w.rows();
  assertEquals([row.plan_name, row.square_plan_variation_id, row.status, await w.premium()], ["annual", ANNUAL, "ACTIVE", true]);
  const days = (new Date(row.current_period_end).getTime() - Date.now()) / 86_400_000;
  assert(days > 363 && days < 368, `${days} ${sub.charged_through_date}`);
});

test("a payment whose order was withdrawn, or is for another place or price, is held for review", async (w) => {
  const link = w.linkOf(await w.checkout(ALICE, { plan: "monthly" })), pay = w.square.pay(link), order = w.square.orders[pay.order_id];
  w.square.subscribe(pay);
  for (const wrong of [{ state: "CANCELED" }, { location_id: "ELSEWHERE" }, { total_money: { amount: 1, currency: "AUD" } }]) {
    const right = { ...order };
    Object.assign(order, wrong);
    assertEquals(await ok(w, "payment.updated", pay), "review");
    assertEquals(await w.premium(), false);
    Object.assign(order, right);
  }
  await ok(w, "payment.updated", pay); // once it is right, it still unlocks
  assertEquals(await w.premium(), true);
});

test("the migration keeps a private copy of both tables", async (w) => {
  assertEquals((await w.sql("select count(*)::int n from billing_backup.billing_subscriptions_pre_hardening"))[0].n, 3);
  assertEquals((await w.sql("select count(*)::int n from billing_backup.square_webhook_events_pre_hardening"))[0].n, 1);
  for (const role of ["anon", "authenticated", "service_role"]) {
    assertEquals((await w.sql("select has_schema_privilege($1, 'billing_backup', 'usage') u", [role]))[0].u, false);
  }
});

test("the database refuses mislabelled rows and keeps old rows as sandbox", async (w) => {
  const old = await w.sql("select environment, checkout_state, count(*)::int n from billing_subscriptions group by 1, 2");
  assertEquals(old, [{ environment: "sandbox", checkout_state: null, n: 3 }]);
  assertEquals((await w.event("old-event")).status, "processed");
  await assertRejects(() => w.sql("update billing_subscriptions set environment = 'production'"));
  await assertRejects(() => w.sql(
    "insert into billing_subscriptions (user_id, account_email, plan_name, square_plan_variation_id, environment) values ($1, 'x', 'monthly', '2JA55XYYNHBEOUDI5QZEKWIV', 'production')", [ALICE]));
});

test("the functions deployed before this change can still write after the migration", async (w) => {
  const admin = w.asRole("service_role") as any;
  const row = await admin.from("billing_subscriptions").insert({
    user_id: BOB, account_email: "x", plan_name: "monthly", square_plan_variation_id: SANDBOX_MONTHLY,
    square_payment_link_id: "l", checkout_url: "u", status: "PENDING",
  }).select().single();
  assertEquals([row.error, row.data.environment], [null, "sandbox"]);
  const event = await admin.from("square_webhook_events").insert({ event_id: "legacy", event_type: "payment.updated" });
  assertEquals([event.error, event.data[0].status], [null, "processed"]);
  const active = await admin.from("billing_subscriptions").update({ status: "ACTIVE", initial_payment_verified: true }).eq("id", row.data.id);
  assertEquals(active.error, null);
  assertEquals(await w.premium(BOB), false); // never counts as production
});

test("students can read only their own rows and write nothing", async (w) => {
  await w.subscribed();
  const as = (u: string) => w.asRole("authenticated", u) as any;
  assertEquals((await as(ALICE).from("billing_subscriptions").select("*")).data.length, 1);
  assertEquals((await as(BOB).from("billing_subscriptions").select("*")).data.length, 0);
  for (const write of [
    as(BOB).from("billing_subscriptions").insert({ user_id: BOB, account_email: "x", plan_name: "monthly", square_plan_variation_id: "x" }),
    as(ALICE).from("billing_subscriptions").update({ status: "ACTIVE" }).eq("user_id", ALICE),
    as(ALICE).from("billing_settings").update({ entitlement_environment: "production" }).eq("id", "true"),
    as(ALICE).from("square_webhook_events").select("*"),
    (w.asRole("service_role") as any).from("billing_settings").update({ entitlement_environment: "production" }).eq("id", "true"),
  ]) assertEquals((await write).error?.code, "42501");
});

Deno.test("the readiness check is read-only, names problems in the log, and never shows a value", async () => {
  const methods: string[] = [], lines: string[] = [], log = console.log;
  const variation = (id: string, amount: number, cadence: string) => ({ object: { type: "SUBSCRIPTION_PLAN_VARIATION", id, subscription_plan_variation_data: { subscription_plan_id: "VNEPTDOJHOA62JH6VIY32JN4", phases: [{ cadence, pricing: { price: { amount, currency: "AUD" } } }] } } });
  const hook = () => ({ enabled: true, notification_url: WEBHOOK_URL, event_types: Object.keys(EVENTS), signature_key: "test-key" });
  const good = (): Record<string, any> => ({
    "/v2/locations/LX8E0SWQ0YN3K": { location: { merchant_id: MERCHANT, status: "ACTIVE", currency: "AUD" } },
    [`/v2/catalog/object/${MONTHLY}`]: variation(MONTHLY, 500, "MONTHLY"), [`/v2/catalog/object/${ANNUAL}`]: variation(ANNUAL, 4500, "ANNUAL"),
    "/v2/webhooks/subscriptions": { subscriptions: [hook()] },
  });
  const run = async (change: (r: Record<string, any>) => void = () => {}, env = {}) => {
    const replies = good(); change(replies);
    const handler = readiness({
      env: (n: string) => ({ ...PRODUCTION, ...env } as Record<string, string>)[n], createClient: () => null,
      fetch: ((url: string, init: any) => {
        methods.push(init.method);
        const r = replies[new URL(url).pathname];
        return Promise.resolve(new Response(JSON.stringify(r ?? { errors: [{ code: "UNAUTHORIZED" }] }), { status: r ? 200 : 401 }));
      }) as any,
    });
    lines.length = 0;
    const post = async () => await (await handler(new Request("https://fn.test", { method: "POST" }))).json();
    const body = await post(); await post();
    assertEquals([lines.length, Object.keys(body)], [1, ["ready"]]); // the second call reuses the answer
    return [body.ready, lines[0]] as [boolean, string];
  };
  console.log = (x: string) => void lines.push(x);
  try {
    assertEquals((await run())[0], true);
    for (const [change, env, expected] of [
      [(r: any) => r[`/v2/catalog/object/${MONTHLY}`] = variation(MONTHLY, 999, "MONTHLY"), {}, /monthly: wrong price/],
      [(r: any) => r["/v2/locations/LX8E0SWQ0YN3K"].location.merchant_id = "x", {}, /another merchant/],
      [(r: any) => r["/v2/webhooks/subscriptions"] = {}, {}, /none is enabled/],
      [(r: any) => r["/v2/webhooks/subscriptions"].subscriptions[0].event_types.pop(), {}, /not subscribed to invoice\.refunded/],
      [(r: any) => r["/v2/webhooks/subscriptions"].subscriptions[0].signature_key = "other", {}, /does not belong to that webhook/],
      [(r: any) => { for (const k in r) delete r[k]; }, {}, /location: Square answered 401 UNAUTHORIZED/],
      [() => {}, { SQUARE_ACCESS_TOKEN: "", SQUARE_LOCATION_ID: "SANDBOXLOC" }, /SQUARE_ACCESS_TOKEN=missing .*not the production location/],
    ] as [(r: any) => void, Record<string, string>, RegExp][]) {
      const [ready, line] = await run(change, env);
      assertEquals(ready, false);
      assertMatch(line, expected);
      assert(!/test-token|test-key|SANDBOXLOC/.test(line));
    }
  } finally {
    console.log = log;
  }
  assertEquals([...new Set(methods)], ["GET"]);
});
