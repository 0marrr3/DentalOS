// Checks whether production billing is ready. Read-only: it cannot create or change anything in Square.
// The reply is only yes or no. What is missing goes to the function log, by name and never by value.
// deno-lint-ignore-file no-explicit-any
import { CURRENCY, type Plan, PLANS, read, SECRETS, SQUARE } from "../_shared/config.ts";
import { constantTimeEqual, type Deps, json } from "../_shared/http.ts";
import { squareClient, SquareError } from "../_shared/square.ts";
import { EVENTS } from "../square-webhook/handler.ts";

const KEEP = 30_000;

export async function findProblems({ env, fetch }: Pick<Deps, "env" | "fetch">): Promise<string[]> {
  const problems = SECRETS.filter((n) => !read(env, n)).map((n) => `${n} is missing`);
  const location = read(env, "SQUARE_LOCATION_ID");
  if (location && location !== SQUARE.locationId) problems.push("SQUARE_LOCATION_ID is not the production location");
  if (!read(env, "SQUARE_ACCESS_TOKEN")) return problems;

  const square = squareClient({ api: SQUARE.api, accessToken: read(env, "SQUARE_ACCESS_TOKEN"), locationId: SQUARE.locationId }, fetch);
  const check = async (what: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      problems.push(`${what}: ${e instanceof SquareError ? `Square answered ${e.status} ${e.codes.join(", ")}` : "could not be checked"}`);
    }
  };
  await check("location", async () => {
    const { location: l } = await square.call("GET", `/v2/locations/${SQUARE.locationId}`);
    if (l?.merchant_id !== SQUARE.merchantId) problems.push("location belongs to another merchant");
    if (l?.status !== "ACTIVE") problems.push("location is not active");
    if (l?.currency !== CURRENCY) problems.push(`location does not use ${CURRENCY}`);
  });
  for (const plan of Object.keys(PLANS) as Plan[]) {
    await check(`${plan} plan`, async () => {
      const { object } = await square.call("GET", `/v2/catalog/object/${SQUARE.variations[plan]}`);
      const data = object?.subscription_plan_variation_data, phases = data?.phases ?? [];
      const price = phases[0]?.pricing?.price ?? phases[0]?.pricing?.price_money;
      if (object?.type !== "SUBSCRIPTION_PLAN_VARIATION" || object.is_deleted) problems.push(`${plan}: not an available plan variation`);
      if (data?.subscription_plan_id !== SQUARE.planId) problems.push(`${plan}: belongs to another plan`);
      if (phases.length !== 1 || phases[0].cadence !== PLANS[plan].cadence) problems.push(`${plan}: wrong billing cadence`);
      if (Number(price?.amount) !== PLANS[plan].amount || price?.currency !== CURRENCY) problems.push(`${plan}: wrong price`);
    });
  }
  await check("webhook", async () => {
    const { subscriptions = [] } = await square.call("GET", "/v2/webhooks/subscriptions");
    const hook = subscriptions.find((s: any) => s.notification_url === SQUARE.webhookUrl && s.enabled);
    if (!hook) return void problems.push("webhook: none is enabled for the exact notification URL");
    const absent = Object.keys(EVENTS).filter((e) => !hook.event_types?.includes(e));
    if (absent.length) problems.push(`webhook: not subscribed to ${absent.join(", ")}`);
    const key = read(env, "SQUARE_WEBHOOK_SIGNATURE_KEY");
    if (key && hook.signature_key && !constantTimeEqual(key, hook.signature_key)) problems.push("SQUARE_WEBHOOK_SIGNATURE_KEY does not belong to that webhook");
  });
  return problems;
}

export const createHandler = (deps: Deps) => {
  const now = deps.now ?? (() => new Date());
  let last: { at: number; ready: Promise<boolean> } | null = null;
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    // One answer is shared for a while, so calling this repeatedly does not reach Square each time.
    if (!last || now().getTime() - last.at > KEEP) {
      last = {
        at: now().getTime(),
        ready: findProblems(deps).then((problems) => {
          const secrets = SECRETS.map((n) => `${n}=${read(deps.env, n) ? "present" : "missing"}`).join(" ");
          console.log(`Billing readiness: ${secrets} | ${problems.length ? problems.join("; ") : "no problems found"}`);
          return problems.length === 0;
        }),
      };
    }
    return json({ ready: await last.ready });
  };
};
