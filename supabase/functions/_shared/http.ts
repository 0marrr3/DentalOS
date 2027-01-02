// Shared request handling: which sites may call us, sign-in, and JSON replies.
// deno-lint-ignore-file no-explicit-any
import { ConfigError, type Env } from "./config.ts";

const LIVE = "https://dentalos-06i0.netlify.app";
const PREVIEW = /^https:\/\/[a-z0-9-]+--dentalos-06i0\.netlify\.app$/;

export type Deps = {
  env: Env;
  createClient: (url: string, key: string, options?: any) => any;
  fetch: typeof fetch;
  now?: () => Date;
};

export const siteKind = (origin: string | null): "live" | "preview" | null =>
  origin === LIVE ? "live" : PREVIEW.test(origin ?? "") ? "preview" : null;

/** Payments only from the live site. Previews share this backend, so this is decided here and not in the page. */
export const siteMayBill = (origin: string | null) => siteKind(origin) === "live";

export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly code = "error") {
    super(message);
  }
}

export function corsHeaders(origin: string | null): Record<string, string> {
  return {
    ...(siteKind(origin) ? { "Access-Control-Allow-Origin": origin! } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });

/** Wraps a browser-facing POST endpoint. Unexpected errors are logged by type and never shown. */
export function endpoint(name: string, run: (req: Request) => Promise<unknown>) {
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req.headers.get("Origin"));
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
    try {
      return json(await run(req), 200, cors);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status, cors);
      console.error(`${name} failed:`, e instanceof Error ? `${e.name}: ${e.message}` : "unknown");
      if (e instanceof ConfigError) {
        return json({ error: "Student Plus is not available right now.", code: "not_configured" }, 503, cors);
      }
      return json({ error: "Something went wrong on our side. Please try again.", code: "server_error" }, 500, cors);
    }
  };
}

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };

export function supabaseEnv(env: Env) {
  const url = env("SUPABASE_URL"), anonKey = env("SUPABASE_ANON_KEY"), serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) throw new ConfigError("Supabase settings are incomplete");
  return { url, anonKey, serviceKey };
}

export const adminClient = ({ env, createClient }: Deps) => {
  const { url, serviceKey } = supabaseEnv(env);
  return createClient(url, serviceKey, clientOptions);
};

export async function requireUser(req: Request, { env, createClient }: Deps) {
  const token = /^Bearer (.+)$/.exec(req.headers.get("Authorization") ?? "")?.[1];
  const { url, anonKey } = supabaseEnv(env);
  const client = token && createClient(url, anonKey, {
    ...clientOptions,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const user = client && (await client.auth.getUser(token)).data?.user;
  if (!user?.id || !user.email) throw new HttpError(401, "Please sign in again.", "signed_out");
  return { client, user: user as { id: string; email: string } };
}

/** Compares secrets without leaking, through timing, how much of a guess was right. */
export function constantTimeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < y.length; i++) diff |= (x[i] ?? 0) ^ y[i];
  return diff === 0;
}
