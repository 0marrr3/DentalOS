// Receives Square events. The only place that can turn a payment into access.
// deno-lint-ignore-file no-explicit-any
import { applyDispute, applyInvoice, applyPayment, applySubscription, type Context, type Outcome } from "../_shared/billing.ts";
import { loadSquareConfig, type SquareConfig } from "../_shared/config.ts";
import { adminClient, constantTimeEqual, type Deps, json } from "../_shared/http.ts";
import { squareClient } from "../_shared/square.ts";
import { createStore } from "../_shared/store.ts";

type Route = { id: (object: any, dataId: string) => string | undefined; run: (ctx: Context, id: string) => Promise<Outcome> };

const payment: Route = { id: (o, id) => o?.payment?.id ?? id, run: applyPayment };
const refund: Route = { id: (o) => o?.refund?.payment_id, run: applyPayment };
const dispute: Route = { id: (o, id) => o?.dispute?.id ?? id, run: applyDispute };
const subscription: Route = { id: (o, id) => o?.subscription?.id ?? id, run: (ctx, id) => applySubscription(ctx, id) };
const invoice: Route = { id: (o, id) => o?.invoice?.id ?? id, run: (ctx, id) => applyInvoice(ctx, id, false) };

/** Keep in step with the event list in docs/square-billing.md; a test compares them. */
export const EVENTS: Record<string, Route> = {
  "payment.created": payment,
  "payment.updated": payment,
  "refund.created": refund,
  "refund.updated": refund,
  "dispute.created": dispute,
  "dispute.state.updated": dispute,
  "subscription.created": subscription,
  "subscription.updated": subscription,
  "invoice.updated": invoice,
  "invoice.payment_made": invoice,
  "invoice.scheduled_charge_failed": { ...invoice, run: (ctx, id) => applyInvoice(ctx, id, true) },
  "invoice.canceled": invoice,
  "invoice.refunded": invoice,
};

/** Square signs the exact notification URL followed by the exact body bytes it sent. */
export async function squareSignature(key: string, url: string, body: string): Promise<string> {
  const text = new TextEncoder();
  const hmac = await crypto.subtle.importKey("raw", text.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", hmac, text.encode(url + body));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

export const createHandler = (deps: Deps) => async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let config: SquareConfig, admin: any;
  try {
    config = loadSquareConfig(deps.env);
    admin = adminClient(deps);
  } catch (e) {
    console.error("square-webhook is not configured:", e instanceof Error ? e.message : "unknown");
    return json({ error: "Webhook is not configured" }, 500);
  }

  const body = await req.text();
  const signature = await squareSignature(config.webhookSignatureKey, config.webhookUrl, body);
  if (!constantTimeEqual(req.headers.get("x-square-hmacsha256-signature") ?? "", signature)) {
    return json({ error: "Invalid signature" }, 403);
  }
  if (req.headers.get("square-environment")?.toLowerCase() !== config.environment) {
    return json({ error: "Event is from a different Square environment" }, 403);
  }

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (typeof event?.event_id !== "string" || typeof event.type !== "string") return json({ error: "Missing event details" }, 400);
  if (event.merchant_id !== config.merchantId) return json({ error: "Event is for a different merchant" }, 403);
  const route = Object.hasOwn(EVENTS, event.type) ? EVENTS[event.type] : null;
  if (!route) return json({ received: true, status: "unsupported" });
  const objectId = route.id(event.data?.object, event.data?.id);
  if (typeof objectId !== "string" || !objectId) return json({ received: true, status: "ignored" });

  const store = createStore(admin, config.environment);
  let began = false;
  try {
    if (!await store.beginEvent(event.event_id, event.type, objectId)) return json({ received: true, status: "duplicate" });
    began = true;
    const ctx = { config, store, square: squareClient(config, deps.fetch), now: deps.now ?? (() => new Date()) };
    const outcome = await route.run(ctx, objectId);
    if (outcome.status === "review") console.error(`Square ${event.type} ${event.event_id} needs review: ${outcome.detail}`);
    await store.endEvent(event.event_id, outcome.status, outcome.detail);
    return json({ received: true, status: outcome.status });
  } catch (e) {
    const reason = e instanceof Error ? e.message : "unknown";
    console.error(`Square ${event.type} ${event.event_id} failed: ${reason}`);
    if (began) {
      try {
        await store.endEvent(event.event_id, "failed", reason);
      } catch (e2) {
        console.error("Could not record the failure:", e2 instanceof Error ? e2.message : "unknown");
      }
    }
    return json({ error: "Processing failed" }, 500); // Square retries for up to 24 hours
  }
};
