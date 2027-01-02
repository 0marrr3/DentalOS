// Square settings. Production only: there is no Sandbox address or plan anywhere in these functions.
// Anything missing or belonging elsewhere throws, so a half-finished setup cannot take payments.

export type Environment = "production";
export type Plan = "monthly" | "annual";
export type Env = (name: string) => string | undefined;

export const CURRENCY = "AUD";
export const PLANS: Record<Plan, { name: string; amount: number; months: number; cadence: string }> = {
  monthly: { name: "Student Plus Monthly", amount: 500, months: 1, cadence: "MONTHLY" },
  annual: { name: "Student Plus Annual", amount: 4500, months: 12, cadence: "ANNUAL" },
};

/** Public identifiers, not secrets. The database enforces the same variation list. */
export const SQUARE = {
  environment: "production" as const,
  api: "https://connect.squareup.com",
  checkoutUrl: /^https:\/\/square\.link\/u\/[A-Za-z0-9_-]+$/,
  merchantId: "MLE42DRKGRAF9",
  locationId: "LX8E0SWQ0YN3K",
  planId: "VNEPTDOJHOA62JH6VIY32JN4",
  variations: { monthly: "SDUBTQXVPFD5F4HOWYQAK2CG", annual: "74WORKETYSJFB5SL2GNV5U77" } as Record<Plan, string>,
  /** Square signs this exact text, so it must match the webhook's address in Square to the character. */
  webhookUrl: "https://znbwzhycrkqhctpbexff.supabase.co/functions/v1/square-webhook",
};

export class ConfigError extends Error {}
export type SquareConfig = typeof SQUARE & { accessToken: string; webhookSignatureKey: string };

export const SECRETS = ["SQUARE_ACCESS_TOKEN", "SQUARE_LOCATION_ID", "SQUARE_WEBHOOK_SIGNATURE_KEY"] as const;
// Secrets pasted into a dashboard easily pick up line breaks, which Square rejects.
export const read = (env: Env, name: string) => env(name)?.trim() ?? "";

/** Every function needs the whole set: taking a payment the webhook cannot verify would charge for nothing. */
export function loadSquareConfig(env: Env): SquareConfig {
  const missing = SECRETS.filter((n) => !read(env, n));
  if (missing.length) throw new ConfigError(`Missing: ${missing.join(", ")}`);
  if (read(env, "SQUARE_LOCATION_ID") !== SQUARE.locationId) {
    throw new ConfigError("SQUARE_LOCATION_ID is not the production location");
  }
  return { ...SQUARE, accessToken: read(env, "SQUARE_ACCESS_TOKEN"), webhookSignatureKey: read(env, "SQUARE_WEBHOOK_SIGNATURE_KEY") };
}
