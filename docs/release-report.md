# Release report, 2 January 2027

**Sales are open, and no real payment has been made yet.** All payment functions are deployed and the readiness
check passed against production Square. Students cannot buy until the website is published. Site access (SSO) was not changed.

## Status

| Item | Status |
| --- | --- |
| Courses renamed to Physiology and Anatomy | Done. Saved data keeps the codes `DSA` and `DSB`, so no migration is needed |
| Checkout, webhook, cancel, status and readiness functions | **Deployed**; source matches the repository |
| Square connection | **Passing** the readiness check |
| Billing migration | **Applied** as `20270101192710`; both tables backed up first, checksums match |
| Sales | **Open** since 2 January 2027 |
| Plan page | Payment page turned on in the code; live once the website is published |
| AI tools | Locked for everyone until a production plan is paid |

## Migration result

All 5 subscription rows and 3 webhook events are still there, now labelled Sandbox. Copies are in the private
schema `billing_backup`, which no browser or function role can open.

## Secrets in Supabase (presence only)

| Name | Present |
| --- | --- |
| `SQUARE_ACCESS_TOKEN` | Yes |
| `SQUARE_LOCATION_ID` | Yes |
| `SQUARE_WEBHOOK_SIGNATURE_KEY` | Yes |

Production Square accepts the access token, and the readiness check found no problem with the location, webhook or
signature key.

## Tests

| Check | Result | Real or simulated |
| --- | --- | --- |
| Billing tests | 52 of 52 | Real migration in a local Postgres; **simulated Square** |
| Study, access and quota tests | 43 of 43 | Real migrations in a local Postgres; simulated Supabase API and AI |
| Type check, `npm audit` | Pass, 0 known vulnerabilities | n/a |
| Browser walkthrough at 390 and 1366 px | 64 of 64 | Chromium; real app and AI; simulated Supabase |
| Plan page with billing on, including buying and cancelling | 12 of 12 | Chromium; simulated billing replies |
| Course names on every page | No old code visible | Chromium; simulated Supabase |
| Live webhook with no or a wrong signature; live checkout when signed out or from a preview | Refused: 403, 403, 401, 403 | **Real, live** (version 11) |
| Readiness check: token, location, plans, prices, webhook | **Passed** | **Real production Square**, read-only |

**Not tested:** a real checkout, payment, webhook event or cancellation at Square; signing in or saving against live Supabase; real emails; the deployed
preview; Safari or an iPhone.

## Owner steps

**To take payments:** follow [Turning payments on](square-billing.md#turning-payments-on).

**To open the site to the public:**

1. In Supabase, under **Authentication**: set the Site URL to `https://dentalos-06i0.netlify.app` and add it,
   with `/**` after it, to Redirect URLs; set up your own email sender (SMTP); then turn on **Confirm email**
   and leaked password protection.
2. Sign up, confirm, reset a password, upload a lecture and save a note on the live site.
3. On an iPhone, in Safari and from the Home Screen: sign in, upload from Files, use the keyboard in forms,
   and open the app offline.
4. Publish a privacy policy and terms, including refunds and automatic renewal, and a way to ask for an
   account to be deleted.
5. Make the site public last. In Netlify, open **Manage** and search for `visibility`.
