// Cancels the signed-in student's own subscription at the end of the period they have paid for.
// Works even while sales are closed: nobody should be stuck paying.
import { type Context, refresh } from "../_shared/billing.ts";
import { loadSquareConfig } from "../_shared/config.ts";
import { adminClient, type Deps, endpoint, HttpError, requireUser, siteMayBill } from "../_shared/http.ts";
import { squareClient, SquareError } from "../_shared/square.ts";
import { createStore } from "../_shared/store.ts";

const live = (status: string | null) => ["ACTIVE", "PENDING", "PAUSED"].includes(status ?? "");

export const createHandler = (deps: Deps) =>
  endpoint("square-cancel-subscription", async (req) => {
    const config = loadSquareConfig(deps.env);
    if (!siteMayBill(req.headers.get("Origin"))) {
      throw new HttpError(403, "Subscriptions cannot be changed on this version of DentalOS.", "wrong_site");
    }
    const { user } = await requireUser(req, deps);
    const store = createStore(adminClient(deps), config.environment);
    const ctx: Context = { config, store, square: squareClient(config, deps.fetch), now: deps.now ?? (() => new Date()) };

    // The subscription always comes from the student's own rows, never from the request.
    const row = (await store.rowsBy("user_id", user.id)).find((r) => r.square_subscription_id && live(r.square_subscription_status));
    if (!row) throw new HttpError(404, "There is no active subscription to cancel.", "no_subscription");
    try {
      let fresh = await refresh(ctx, row.id);
      if (live(fresh.square_subscription_status) && !fresh.cancel_at) {
        await ctx.square.cancelSubscription(row.square_subscription_id!);
        fresh = await refresh(ctx, row.id);
        if (live(fresh.square_subscription_status) && !fresh.cancel_at) throw new Error("Square accepted the cancellation but shows no end date");
      }
      return { cancelled: true, cancel_at: fresh.cancel_at, access_until: fresh.current_period_end };
    } catch (e) {
      if (!(e instanceof SquareError)) throw e;
      console.error("Cancel failed:", e.message);
      throw new HttpError(502, "Square could not confirm the cancellation. Your subscription may still be active, so please try again.", "square_error");
    }
  });
