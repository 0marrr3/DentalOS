// Minimal Square API client. Every failure throws; nothing is swallowed.
// deno-lint-ignore-file no-explicit-any
import type { SquareConfig } from "./config.ts";

export class SquareError extends Error {
  constructor(readonly status: number, readonly codes: string[], path: string) {
    super(`Square ${status} on ${path}: ${codes.join(", ") || "no error code"}`);
  }
}

export type Square = ReturnType<typeof squareClient>;

export function squareClient(config: Pick<SquareConfig, "api" | "accessToken" | "locationId">, fetcher: typeof fetch) {
  async function call(method: string, path: string, body?: unknown): Promise<any> {
    const res = await fetcher(config.api + path, {
      method,
      headers: {
        "Square-Version": "2026-12-16",
        "Authorization": `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data: any = await res.json().catch(() => null);
    if (!res.ok || !data) {
      throw new SquareError(res.status, (data?.errors ?? []).map((e: any) => `${e.code}${e.field ? ` (${e.field})` : ""}`), path.split("?")[0]);
    }
    return data;
  }
  const id = encodeURIComponent;
  return {
    call,
    payment: async (x: string) => (await call("GET", `/v2/payments/${id(x)}`)).payment,
    order: async (x: string) => (await call("GET", `/v2/orders/${id(x)}`)).order,
    invoice: async (x: string) => (await call("GET", `/v2/invoices/${id(x)}`)).invoice,
    dispute: async (x: string) => (await call("GET", `/v2/disputes/${id(x)}`)).dispute,
    subscription: async (x: string) => (await call("GET", `/v2/subscriptions/${id(x)}`)).subscription,
    subscriptionsOf: async (customerId: string): Promise<any[]> => {
      const found: any[] = [];
      let cursor: string | undefined;
      do {
        const page = await call("POST", "/v2/subscriptions/search", {
          query: { filter: { customer_ids: [customerId], location_ids: [config.locationId] } },
          ...(cursor ? { cursor } : {}),
        });
        found.push(...(page.subscriptions ?? []));
        cursor = page.cursor;
      } while (cursor);
      return found;
    },
    /** Square keeps access running to the end of the paid period, then cancels. */
    cancelSubscription: async (x: string) => (await call("POST", `/v2/subscriptions/${id(x)}/cancel`, {})).subscription,
    createLink: (body: unknown) => call("POST", "/v2/online-checkout/payment-links", body),
    deleteLink: (x: string) => call("DELETE", `/v2/online-checkout/payment-links/${id(x)}`),
  };
}

export const isNotFound = (e: unknown) => e instanceof SquareError && e.status === 404;
