# AI study tools

Notes, flashcards, quizzes and the AI tutor call a real model from Netlify Functions. Nothing is
simulated: if the model cannot be reached, the student sees an error and the request is not counted.

## Settings

Set these in the Netlify project, never in `public/`.

| Name | Needed? | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No, on Netlify | Netlify AI Gateway supplies it. Set your own to be billed by OpenAI directly |
| `OPENAI_BASE_URL` | No | Supplied with the gateway key. Leave it unset when you use your own OpenAI key |
| `AI_MODEL` | No | Replaces the default, `gpt-5.4-mini`. It must support structured outputs |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | No | Point the functions at another Supabase project, for testing |

With no key, requests fail with `ai_not_configured` and the Plan page says so. Gateway use is charged
to the Netlify team's credits.

## Database

The study and quiz migrations are applied to the live project. `supabase db push` would apply only the
billing migration, so read `docs/square-billing.md` first.

A quiz question is saved as `{ type: "mcq", options, answer_index, answer, … }` or
`{ type: "short", answer, key_points, … }`. `submit_quiz_attempt(p_quiz, p_answers)` takes one answer per
question, in order: `{ choice }` or `{ text, mark }`, where `mark` is 0, 0.5 or 1.

## Who can use it

Each request is checked in this order: signed in, Student Plus, valid input, then allowance. Student Plus
means the database's `has_student_plus()` agrees **and** there is a paid-up subscription to a *production*
Square plan. The second check matters today: the live database rule also accepts Sandbox payments, which
anyone can make with a published test card (`netlify/lib/entitlement.ts`).
The functions act as the student, using the student's own token. There is no service-role key, so row
level security also applies on the server.

## Limits

| What | Limit |
| --- | --- |
| AI requests | 20 in 24 hours and 200 in 30 days, per student. Failed requests are given back, up to 5 a day |
| Requests per network address | 60 a minute for each endpoint |
| Material | 5 resources and notes at a time; 60,000 characters go to the model |
| Files | PDF, .docx, .txt, .md up to 25 MB, 800 pages, 2 million characters; 200 resources |
| Output | 30 cards, 20 questions |

Browsers can call the database's `release_ai_usage` directly. So that nobody can take back a request that
worked, the server records each failure in Netlify Blobs (`ai-refunds`) and counts every other released
request as used.

Scanned PDFs without text are saved and marked as needing OCR, which DentalOS does not do.

When material is too long, the passages that share words with the topic are used. With no topic, evenly
spaced passages are used. The student is told either way.

## How sources are checked

The model must copy a quote for every claim it says comes from the student's material. The server looks
for that quote in the text it sent. If it is there, the page or section is shown. If not, the claim is
labelled general knowledge in notes and answers, and the card or question is dropped.

Multiple-choice answers are matched to an option by their text, and options are shuffled by the server.
A question whose answer is not one of its options is dropped.

This proves the quote exists, not that the AI's sentence says exactly the same thing, so the app asks
students to compare important facts with their lecture.

## Logs

One line per request: tool, model, result, time and token counts. Questions, source text and answers
are never logged. Tutor conversations stay in the browser until saved as a note.

## Tests

`npm test` uses the real endpoints, database migrations and client libraries. Supabase's HTTP API and
the AI provider are local stand-ins, so these tests say nothing about the real model's quality.
