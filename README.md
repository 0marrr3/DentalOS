# DentalOS

An installable study app for dental students: clinical logbook, notes, resources, flashcards, quizzes
and an AI tutor. Plain HTML, CSS and JavaScript in `public/`, with no build step. The 3D teeth are
drawn by `public/teeth.js` from a table of measurements, so there are no model files. The Anatomy Lab
(`public/anatomy.js`) pins structures on public-domain plates; see
`docs/anatomy-lab.md` before moving a pin or adding a plate.

| Part | Where |
| --- | --- |
| App | `public/` (the only folder that is served) |
| AI, file reading and access checks | `netlify/functions/`, `netlify/lib/` |
| 3D teeth and Anatomy Lab content, for Student Plus only | `netlify/lab/`, sent by `/api/lab` |
| Accounts, data and private files | Supabase, described by `supabase/migrations/` |
| Student Plus payments | `supabase/functions/`, sales open, first real payment pending; see `docs/square-billing.md` |

Notes, resources, flashcard review and the logbook are free. The AI tools, 3D teeth and the Anatomy Lab need
Student Plus, which the server checks on every request. See `docs/ai-study.md` for AI setup, limits and how sources are checked, and
`docs/release-report.md` for what is left to do before launch.

## Working on it

```
npm ci
npm run check          # typecheck and study tests
npm run test:billing   # billing tests (needs Deno)
netlify dev            # the app, with real AI through Netlify AI Gateway
```

`netlify dev` talks to the live Supabase project unless you set `SUPABASE_URL` and
`SUPABASE_PUBLISHABLE_KEY` and change `public/config.js` to match.

## Rules

- The browser gets only the Supabase publishable key. AI and Square keys stay on the server.
- Row level security limits every student to their own rows and files.
- Everything in `public/` can be opened by anyone. Keep Student Plus content in `netlify/lab/`.
- Keep `public/googlebea5687d77f6959a.html`. Google Search Console rechecks it to confirm who owns the site.
- When you change a file in `public/`, raise the cache version in `public/sw.js`.
- `public/vendor/supabase.js` is a copy of the library in `package-lock.json`. After upgrading, copy it again;
  a test fails if the two differ.
- Pages run no inline or third-party scripts. The policy in `netlify.toml` blocks them, and names the
  Supabase project, so change it there too if `public/config.js` changes.
- This is a personal learning tool, not a patient record, clinical advice or a university sign-off
  system. Never enter patient-identifiable information.
