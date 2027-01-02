// A real Postgres (PGlite) running the real migration, and a stand-in for Square that keeps state.
// deno-lint-ignore-file no-explicit-any
import { PGlite } from "npm:@electric-sql/pglite@0.3.16";
import { createHandler as checkout } from "../../supabase/functions/square-create-checkout/handler.ts";
import { createHandler as webhook, squareSignature } from "../../supabase/functions/square-webhook/handler.ts";
import { createHandler as cancel } from "../../supabase/functions/square-cancel-subscription/handler.ts";
import { createHandler as status } from "../../supabase/functions/billing-status/handler.ts";

export const ALICE = "00000000-0000-4000-8000-000000000001", BOB = "00000000-0000-4000-8000-000000000002";
export const LIVE = "https://dentalos-06i0.netlify.app", PREVIEW = "https://agent-abc--dentalos-06i0.netlify.app";

export const PRODUCTION: Record<string, string> = {
  SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
  SQUARE_ACCESS_TOKEN: "test-token", SQUARE_WEBHOOK_SIGNATURE_KEY: "test-key",
  SQUARE_LOCATION_ID: "LX8E0SWQ0YN3K",
};
// Written out here, not imported, so the tests notice if the functions' own copy changes.
export const MONTHLY = "SDUBTQXVPFD5F4HOWYQAK2CG", ANNUAL = "74WORKETYSJFB5SL2GNV5U77", SANDBOX_MONTHLY = "2JA55XYYNHBEOUDI5QZEKWIV";
export const WEBHOOK_URL = "https://znbwzhycrkqhctpbexff.supabase.co/functions/v1/square-webhook", MERCHANT = "MLE42DRKGRAF9";

const read = (path: string) => Deno.readTextFile(new URL(path, import.meta.url));
let template: Blob | undefined;
async function database() {
  if (!template) {
    const db = new PGlite();
    await db.exec(await read("baseline.sql"));
    await db.exec(await read("../../supabase/migrations/20270101192710_square_billing_hardening.sql"));
    template = await db.dumpDataDir("none") as Blob;
    await db.close();
  }
  const db = new PGlite({ loadDataDir: template, parsers: { 1082: (v) => v } });
  await db.waitReady;
  return db;
}

/** The few supabase-js calls the functions use, run as the matching database role. */
function client(db: PGlite, role: "service_role" | "authenticated", user = "") {
  const run = async (sql: string, args: unknown[]) => {
    try {
      const rows = await db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
        return (await tx.query(sql, args)).rows;
      });
      return { data: JSON.parse(JSON.stringify(rows)), error: null };
    } catch (e: any) {
      return { data: null, error: { code: e.code, message: e.message } };
    }
  };
  const from = (table: string) => {
    let verb = "select", columns = "*", values: any = {}, order = "";
    const where: [string, unknown][] = [];
    const bind = (v: unknown) => (v && typeof v === "object" ? JSON.stringify(v) : v);
    const go = () => {
      const args: unknown[] = [];
      const $ = (v: unknown) => `$${args.push(bind(v))}`;
      const keys = Object.keys(values);
      const target = `public.${table}`;
      const head = verb === "insert"
        ? `insert into ${target} (${keys}) values (${keys.map((k) => $(values[k]))}) returning *`
        : verb === "update"
        ? `update ${target} set ${keys.map((k) => `${k} = ${$(values[k])}`)}`
        : `select ${columns} from ${target}`;
      const filter = where.length ? " where " + where.map(([c, v]) => `${c}::text = ${$(v)}::text`).join(" and ") : "";
      return run(verb === "insert" ? head : head + filter + order + (verb === "update" ? " returning *" : ""), args);
    };
    const one = async (strict: boolean) => {
      const r = await go();
      if (r.error) return r;
      if (r.data.length > 1 || (strict && !r.data.length)) return { data: null, error: { code: "PGRST116", message: "row count" } };
      return { data: r.data[0] ?? null, error: null };
    };
    const q: any = {
      select: (c = "*") => (columns = c, q),
      insert: (v: any) => (verb = "insert", values = v, q),
      update: (v: any) => (verb = "update", values = v, q),
      eq: (c: string, v: unknown) => (where.push([c, v]), q),
      order: (c: string, o: any) => (order = ` order by ${c} ${o?.ascending ? "asc" : "desc"}`, q),
      maybeSingle: () => one(false),
      single: () => one(true),
      then: (ok: any, no: any) => go().then(ok, no),
    };
    return q;
  };
  return {
    from,
    rpc: async (name: string) => {
      const r = await run(`select public.${name}() as v`, []);
      return r.error ? r : { data: r.data[0].v, error: null };
    },
    auth: {
      getUser: () => Promise.resolve({ data: { user: user ? { id: user, email: user === ALICE ? "alice@uni.edu" : "bob@uni.edu" } : null } }),
    },
  };
}

/** Square, as far as its public documentation describes it. */
class FakeSquare {
  links: Record<string, any> = {};
  orders: Record<string, any> = {};
  payments: Record<string, any> = {};
  subscriptions: Record<string, any> = {};
  invoices: Record<string, any> = {};
  disputes: Record<string, any> = {};
  keys: Record<string, any> = {};
  calls: string[] = [];
  down = false;
  n = 0;
  constructor(readonly env: Record<string, string>, readonly now: () => Date) {}
  id = (p: string) => `${p}-${++this.n}`;

  fetch = async (input: any, init: any = {}): Promise<Response> => {
    await Promise.resolve();
    const url = new URL(String(input)), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null;
    this.calls.push(`${method} ${url.origin}${url.pathname}`);
    const reply = (x: any, s = 200) => new Response(JSON.stringify(x), { status: s });
    if (url.origin !== "https://connect.squareup.com") throw new Error(`Wrong Square host: ${url.origin}`);
    if (this.down) return reply({ errors: [{ code: "SERVICE_UNAVAILABLE" }] }, 503);
    const [, , kind, id, action] = url.pathname.split("/").map(decodeURIComponent);
    const get = (table: Record<string, any>, name: string, key = id) =>
      table[key] ? reply({ [name]: table[key] }) : reply({ errors: [{ code: "NOT_FOUND" }] }, 404);
    if (kind === "online-checkout" && method === "POST") {
      if (this.keys[body.idempotency_key]) return reply(this.keys[body.idempotency_key]);
      const orderId = this.id("order"), linkId = this.id("link");
      this.orders[orderId] = { id: orderId, state: "DRAFT", location_id: body.quick_pay.location_id, total_money: body.quick_pay.price_money };
      const link = { id: linkId, order_id: orderId, url: `https://square.link/u/${linkId}` };
      this.links[linkId] = { ...link, body };
      return reply(this.keys[body.idempotency_key] = { payment_link: link, related_resources: { orders: [this.orders[orderId]] } });
    }
    if (kind === "online-checkout" && method === "DELETE") {
      const link = this.links[url.pathname.split("/").pop()!];
      if (!link) return reply({ errors: [{ code: "NOT_FOUND" }] }, 404);
      this.orders[link.order_id].state = "CANCELED";
      delete this.links[link.id];
      return reply({ id: link.id });
    }
    if (kind === "subscriptions" && id === "search") {
      const { customer_ids } = body.query.filter;
      return reply({ subscriptions: Object.values(this.subscriptions).filter((s: any) => customer_ids.includes(s.customer_id)) });
    }
    if (kind === "subscriptions" && action === "cancel") {
      this.subscriptions[id].canceled_date = this.subscriptions[id].charged_through_date;
      return get(this.subscriptions, "subscription");
    }
    const table: any = { payments: [this.payments, "payment"], orders: [this.orders, "order"], invoices: [this.invoices, "invoice"], disputes: [this.disputes, "dispute"], subscriptions: [this.subscriptions, "subscription"] };
    return get(table[kind][0], table[kind][1]);
  };

  // ----- things a buyer, a bank or time can do -----
  pay(linkId: string, o: { status?: string; amount?: number; currency?: string; customer?: string | null } = {}) {
    const link = this.links[linkId], q = link.body.quick_pay;
    const money = { amount: o.amount ?? q.price_money.amount, currency: o.currency ?? "AUD" };
    const p: any = {
      id: this.id("pay"), status: o.status ?? "COMPLETED", amount_money: money, total_money: money, order_id: link.order_id,
      location_id: q.location_id, customer_id: o.customer === undefined ? "cust-1" : o.customer ?? undefined,
      note: link.body.payment_note, created_at: this.now().toISOString(), buyer_email_address: "someone-else@gmail.com",
    };
    this.payments[p.id] = p;
    if (p.status === "COMPLETED") Object.assign(this.orders[link.order_id], { state: "OPEN", tenders: [{ id: p.id, payment_id: p.id }] });
    return p;
  }
  subscribe(payment: any, o: { customer?: string; invoice?: boolean; variation?: string } = {}) {
    const link: any = Object.values(this.links).find((l: any) => l.order_id === payment.order_id);
    const start = this.now(), end = new Date(start);
    const annual = payment.amount_money.amount === 4500;
    end.setUTCMonth(end.getUTCMonth() + (annual ? 12 : 1));
    end.setUTCDate(end.getUTCDate() - 1);
    const s: any = {
      id: this.id("sub"), status: "ACTIVE", customer_id: o.customer ?? payment.customer_id ?? "cust-1", created_at: start.toISOString(),
      plan_variation_id: o.variation ?? link.body.checkout_options.subscription_plan_id, start_date: start.toISOString().slice(0, 10), invoice_ids: [],
    };
    if (o.invoice !== false) {
      const inv = { id: this.id("inv"), subscription_id: s.id, order_id: payment.order_id, status: "PAID" };
      this.invoices[inv.id] = inv;
      s.invoice_ids = [inv.id];
      s.charged_through_date = end.toISOString().slice(0, 10);
    }
    return this.subscriptions[s.id] = s;
  }
  bill(sub: any, through: string, invoiceStatus = "UNPAID") {
    const inv = { id: this.id("inv"), subscription_id: sub.id, order_id: this.id("order"), status: invoiceStatus };
    this.orders[inv.order_id] = { id: inv.order_id, state: "OPEN" };
    this.invoices[inv.id] = inv;
    sub.invoice_ids.unshift(inv.id);
    sub.charged_through_date = through; // moves when the invoice is sent, paid or not
    return inv;
  }
  settle(inv: any, amount = 500) {
    const money = { amount, currency: "AUD" };
    const p: any = { id: this.id("pay"), status: "COMPLETED", amount_money: money, order_id: inv.order_id, location_id: this.env.SQUARE_LOCATION_ID, customer_id: "cust-1", created_at: this.now().toISOString() };
    this.payments[p.id] = p;
    this.orders[inv.order_id].tenders = [{ payment_id: p.id }];
    inv.status = "PAID";
    return p;
  }
}

export async function world(env: Record<string, string> = PRODUCTION) {
  const db = await database();
  await db.exec("update public.billing_settings set entitlement_environment = 'production', checkout_open = true");
  let offset = 0;
  const now = () => new Date(Date.now() + offset);
  const square = new FakeSquare(env, now);
  const settings = { ...env };
  const deps: any = {
    env: (n: string) => settings[n], fetch: square.fetch, now,
    createClient: (_: string, key: string, o: any) =>
      key === "service" ? client(db, "service_role") : client(db, "authenticated", o.global.headers.Authorization.replace("Bearer ", "")),
  };
  const post = (handler: any) => async (user: string | null, body: unknown = {}, origin: string | null = LIVE) => {
    const headers: Record<string, string> = {};
    if (user) headers.Authorization = `Bearer ${user}`;
    if (origin) headers.Origin = origin;
    const res = await handler(deps)(new Request("https://fn.test", { method: "POST", headers, body: JSON.stringify(body) }));
    return { code: res.status as number, headers: res.headers as Headers, body: await res.json() };
  };
  const send = async (type: string, object: any, o: { id?: string; signature?: string; env?: string | null; key?: string; merchant?: string; url?: string } = {}) => {
    const name = type.split(".")[0];
    const raw = JSON.stringify({ merchant_id: o.merchant ?? MERCHANT, event_id: o.id ?? crypto.randomUUID(), type, data: { id: object.id, object: { [name]: object } } });
    const headers: Record<string, string> = { "x-square-hmacsha256-signature": o.signature ?? await squareSignature(o.key ?? "test-key", o.url ?? WEBHOOK_URL, raw) };
    if (o.env !== null) headers["square-environment"] = o.env ?? "Production";
    const res = await webhook(deps)(new Request("https://fn.test", { method: "POST", headers, body: raw }));
    return { code: res.status, body: await res.json() };
  };
  const w = {
    db, square, settings, deps, send,
    checkout: post(checkout), cancel: post(cancel), status: post(status),
    sql: async (q: string, a: unknown[] = []) => (await db.query<any>(q, a)).rows,
    asRole: client.bind(null, db),
    rows: async (user = ALICE) => (await db.query<any>("select * from public.billing_subscriptions where user_id = $1 order by created_at desc", [user])).rows,
    premium: async (user = ALICE) => (await client(db, "authenticated", user).rpc("has_student_plus") as any).data,
    event: async (id: string) => (await db.query<any>("select * from public.square_webhook_events where event_id = $1", [id])).rows[0],
    /** Moves the functions' clock. The database keeps real time. */
    travel: (days: number) => {
      offset += days * 86_400_000;
    },
    /** A checkout taken all the way to an active subscription. */
    async subscribed(user = ALICE, plan = "monthly") {
      const link = (await w.checkout(user, { plan })).body.checkout_url.split("/").pop();
      const payment = square.pay(link), sub = square.subscribe(payment);
      await send("payment.updated", payment);
      await send("subscription.created", sub);
      return { link, payment, sub };
    },
    linkOf: (r: { body: any }) => r.body.checkout_url.split("/").pop() as string,
    close: () => db.close(),
  };
  return w;
}
