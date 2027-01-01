# DentalOS v2 — Cloud-ready foundation

Responsive installable PWA with a personal clinical logbook, Supabase authentication/cloud sync integration, a DSA/DSB study hub starter, and an AI tutor Edge Function scaffold.

## What works now
- Responsive dashboard, logbook CRUD, search/filter and JSON export.
- Supabase email/password sign-up, sign-in, password-reset email flow (once configured).
- User-scoped cloud logbook reads/writes using Row Level Security.
- DSA/DSB study hub landing cards reflecting broad subject areas in the supplied notes.
- AI tutor interface accepting a question and optional pasted source excerpt.
- Supabase Edge Function scaffold that keeps the AI provider key on the server.

## Required setup (not activated yet)
1. Create a Supabase project at https://supabase.com.
2. Open SQL Editor and run `supabase-setup.sql`.
3. Copy `config.example.js` to `config.js` (or edit `config.js`) and enter the project's Project URL and publishable/anon key.
4. In Supabase Authentication settings, configure the site's allowed redirect URLs and email confirmation.
5. Deploy the Edge Function:
   - Install Supabase CLI and log in.
   - `supabase functions deploy dentalos-tutor`
   - `supabase secrets set OPENAI_API_KEY=YOUR_PROVIDER_KEY`
6. Host the folder over HTTPS (Netlify, Cloudflare Pages, etc.). Service workers need HTTPS or localhost.

## Security notes
- Browser code must contain only the Supabase publishable/anon key. Never expose a service-role key or AI provider secret.
- RLS policies restrict clinical entries and study file objects to the signed-in owner.
- Supabase Auth manages passwords; DentalOS does not store raw passwords.
- This is a starter implementation. Before real use, test auth confirmation, reset redirects, RLS, cross-device conflict handling, backups, and account deletion.
- The AI tutor only receives the question and optional excerpt supplied in the interface. It does NOT yet parse or index the entire DSA/DSB PDFs.

## DSA / DSB source map (initial)
- DEN1DSA notes: anatomy and physiology foundations, cells and tissues, organ systems, digestive function and salivary-gland material.
- DEN1DSB notes: oral cavity and vestibule, palate, tongue/papillae, salivary glands and ducts, oral/head-and-neck anatomy and related sensory innervation.

These are broad topic labels, not a complete extraction of either PDF. The full searchable course library requires a PDF text extraction/chunking/indexing pipeline. The original notes should remain the source of truth; AI should not silently substitute general knowledge.

## Privacy and scope
Personal learning logbook only; not an official clinical record, patient chart, competency sign-off or university system. Never store patient-identifiable information. Follow university and placement policies.
