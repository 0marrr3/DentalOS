// Database access for billing. Every query is limited to one Square environment, and every
// database error throws.
// deno-lint-ignore-file no-explicit-any
import type { Environment, Plan } from "./config.ts";

export type Row = {
  id: string;
  user_id: string;
  account_email: string;
  environment: Environment;
  plan_name: Plan;
  square_plan_variation_id: string;
  square_payment_link_id: string | null;
  square_order_id: string | null;
  checkout_url: string | null;
  checkout_state: "creating" | "open" | "paid" | "closed" | null;
  checkout_return_url: string | null;
  square_customer_id: string | null;
  square_subscription_id: string | null;
  square_subscription_status: string | null;
  square_payment_id: string | null;
  payment_status: string | null;
  initial_payment_verified: boolean;
  initial_paid_at: string | null;
  funding_payment_id: string | null;
  funding_refunded_amount: number;
  latest_invoice_id: string | null;
  latest_invoice_status: string | null;
  latest_invoice_charge_failed: boolean;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at: string | null;
  disputes: Record<string, { state: string; payment_id: string }>;
  status: string;
  created_at: string;
  last_synced_at: string | null;
  row_version: number;
};

export type Store = ReturnType<typeof createStore>;

const must = ({ data, error }: { data: any; error: any }) => {
  if (error) throw new Error(`Database error ${error.code ?? ""}: ${error.message ?? ""}`);
  return data;
};

export function createStore(admin: any, environment: Environment) {
  const subs = () => admin.from("billing_subscriptions");
  const events = () => admin.from("square_webhook_events");
  const rowsBy = async (column: string, value: string): Promise<Row[]> =>
    must(await subs().select("*").eq("environment", environment).eq(column, value).order("created_at", { ascending: false }));

  return {
    rowsBy,
    rowBy: async (column: string, value: string | null | undefined): Promise<Row | null> =>
      value ? (await rowsBy(column, value))[0] ?? null : null,

    /** Writes only if nobody changed the row since it was read. Returns null when someone did. */
    update: async (row: Row, patch: Partial<Row>): Promise<Row | null> =>
      must(await subs().update({ ...patch, row_version: row.row_version + 1, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("row_version", row.row_version).select("*").maybeSingle()),

    /** Returns null when the student already has an unfinished checkout. */
    insertCheckout: async (row: Partial<Row>): Promise<Row | null> => {
      const result = await subs().insert({ ...row, environment, checkout_state: "creating", status: "PENDING" }).select("*").single();
      return result.error?.code === "23505" ? null : must(result);
    },

    /** True only once the owner has opened sales, and payments would unlock something. */
    salesOpen: async (): Promise<boolean> => {
      const s = must(await admin.from("billing_settings").select("*").maybeSingle());
      return s?.checkout_open === true && s.entitlement_environment === environment;
    },

    /** Notes that an event arrived. Returns false if it was already dealt with. */
    beginEvent: async (id: string, type: string, objectId: string): Promise<boolean> => {
      const inserted = await events().insert({
        event_id: id, event_type: type, object_id: objectId, environment, status: "received", processed_at: null,
      });
      if (!inserted.error) return true;
      if (inserted.error.code !== "23505") must(inserted);
      const seen = must(await events().select("status, attempts").eq("event_id", id).maybeSingle());
      if (seen && !["received", "failed"].includes(seen.status)) return false;
      must(await events().update({ status: "received", attempts: (seen?.attempts ?? 0) + 1 }).eq("event_id", id));
      return true;
    },
    endEvent: async (id: string, status: "processed" | "ignored" | "review" | "failed", detail: string | null) => {
      must(await events().update({
        status, detail: detail?.slice(0, 300) ?? null,
        processed_at: status === "failed" ? null : new Date().toISOString(),
      }).eq("event_id", id));
    },
  };
}
