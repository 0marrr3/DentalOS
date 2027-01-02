// Calls the real endpoints with the real supabase-js, OpenAI and Netlify Blobs clients; the remote services are local stand-ins.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { after, before, beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'
import { A, B, createDatabase, type TestDatabase } from './support/database.ts'
import { startFakeSupabase } from './support/fake-supabase.ts'

type Handler = (req: Request) => Promise<Response>
let t: TestDatabase, fake: Awaited<ReturnType<typeof startFakeSupabase>>, ai: Handler, sources: Handler, entitlement: Handler
let reply: { status?: number; output?: unknown; raw?: string; finish?: string } = {}, prompts: any[] = []
const blobs = new BlobsServer({ directory: mkdtempSync(`${tmpdir()}/blobs-`), token: 't' })
const model = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c
  prompts.push(JSON.parse(body))
  res.writeHead(reply.status ?? 200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(reply.status ? { error: { message: 'nope' } } : { choices: [{ finish_reason: reply.finish ?? 'stop', message: { role: 'assistant', content: reply.raw ?? JSON.stringify(reply.output) } }] }))
})

before(async () => {
  t = await createDatabase(); fake = await startFakeSupabase(t)
  await new Promise<void>(r => model.listen(0, '127.0.0.1', r))
  process.env.SUPABASE_URL = fake.url
  const edgeURL = `http://127.0.0.1:${(await blobs.start()).port}`
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL, uncachedEdgeURL: edgeURL, token: 't', siteID: 'site' })).toString('base64')
  process.env.OPENAI_API_KEY = 'test'; process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(model.address() as AddressInfo).port}`
  ai = (await import('../../netlify/functions/ai.mts')).default as Handler
  sources = (await import('../../netlify/functions/sources.mts')).default as Handler
  entitlement = (await import('../../netlify/functions/entitlement.mts')).default as Handler
})
after(async () => { await blobs.stop(); fake.close(); model.closeAllConnections(); model.close() })
beforeEach(async () => { reply = {}; prompts = []; await t.db.query('delete from ai_usage'); await t.setPlan(A, 'ACTIVE', true); await t.setPlan(B, 'ACTIVE', true) })

async function call(h: Handler, path: string, token: string | null, body?: unknown) {
  const res = await h(new Request(`http://site${path}`, { method: body ? 'POST' : 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined }))
  return { status: res.status, ...(await res.json() as any) }
}
const TEXT = '# Palate\nThe hard palate is formed by the maxilla and the palatine bones.\n# Glands\nThe parotid duct opens opposite the maxillary second molar.'
const QUOTE = 'parotid duct opens opposite the maxillary second molar'
const paste = async (token = 'token-a') => (await call(sources, '/api/sources', token, { course: 'DSB', title: 'Lecture 3', text: TEXT })).source
const used = async (uid = A) => (await t.as(uid, 'select ai_usage_status() s'))[0].s.used_day
const card = (o = {}) => ({ front: 'Where does the parotid duct open?', back: 'Opposite the maxillary second molar', style: 'recall', difficulty: 'easy', basis: 'source', ref: 'P2', quote: QUOTE, ...o })

test('every endpoint needs a valid sign-in', async () => {
  for (const token of [null, 'forged']) {
    assert.equal((await call(ai, '/api/ai/notes', token, { course: 'DSA', topic: 'x' })).status, 401)
    assert.equal((await call(sources, '/api/sources', token, { course: 'DSA', title: 'x', text: 'y' })).status, 401)
    assert.equal((await call(entitlement, '/api/entitlement', token)).status, 401)
  }
})
test('AI is refused before the model is called unless the plan is ACTIVE and payment is verified', async () => {
  for (const [s, v, left] of [['PENDING', false, '20 days'], ['PENDING', true, '20 days'], ['ACTIVE', false, '20 days'], ['ACTIVE', true, '-3 days'], ['CANCELED', true, '20 days'], ['PAUSED', true, '20 days'], ['FAILED', false, '20 days']] as const) {
    await t.setPlan(A, s, v, left)
    for (const kind of ['notes', 'flashcards', 'quiz', 'assistant']) {
      const r = await call(ai, `/api/ai/${kind}`, 'token-a', { course: 'DSA', topic: 'x', question: 'x' })
      assert.equal(r.status, 402, `${s}/${v}/${kind}`); assert.equal(r.code, 'premium_required')
    }
    const e = await call(entitlement, '/api/entitlement', 'token-a')
    assert.equal(e.premium, false)
  }
  // A real subscription unlocks nothing until the owner opens the plan.
  await t.setPlan(A, 'ACTIVE', true); await t.db.query(`update billing_settings set entitlement_environment='none'`)
  assert.equal((await call(ai, '/api/ai/notes', 'token-a', { course: 'DSA', topic: 'x' })).status, 402)
  assert.equal(prompts.length, 0); assert.equal(await used(), 0)
})
test('notes: found quotes are cited; invented citations become general knowledge', async () => {
  const src = await paste()
  const p = (text: string, o = {}) => ({ text, basis: 'source', ref: 'P2', quote: QUOTE, ...o })
  reply.output = { title: 'Glands', overview: [p('The duct opens by the second molar.'), p('Invented. [Source: Lecture 9, Page 4]', { quote: 'this sentence was never in the lecture' })], sections: [], key_terms: [], clinical_links: [p('Relevant to scaling.')], summary: [p('Remember this.')], self_test: [], not_covered: ['Nerves'] }
  const r = await call(ai, '/api/ai/notes', 'token-a', { course: 'DSB', topic: 'glands', sourceIds: [src.id] })
  assert.equal(r.status, 200)
  assert.match(r.content, /second molar\. \[Source: Lecture 3, Section: Glands\]/)
  assert.match(r.content, /## Clinical relevance/); assert.match(r.content, /## Summary/)
  assert.match(r.content, /Invented\. \[General knowledge\]/); assert.doesNotMatch(r.content, /Lecture 9/)
  assert.deepEqual(r.stats, { source: 3, general: 1, rejected: 1 }); assert.equal(r.usage.usedDay, 1)
})
test('flashcards: unsupported cards are dropped; general ones only when allowed, and labelled', async () => {
  const src = await paste(), general = card({ front: 'General fact?', basis: 'general', ref: null, quote: null })
  reply.output = { cards: [card(), card({ front: 'Made up?', quote: 'the duct is exactly nine centimetres long' }), general] }
  let r = await call(ai, '/api/ai/flashcards', 'token-a', { sourceIds: [src.id], count: 10 })
  assert.equal(r.cards.length, 1); assert.equal(r.dropped, 2); assert.equal(r.cards[0].source_ref, 'Lecture 3, Section: Glands')
  r = await call(ai, '/api/ai/flashcards', 'token-a', { sourceIds: [src.id], count: 10, includeGeneral: true })
  assert.deepEqual(r.cards.map((c: any) => c.basis), ['source', 'general'])
  assert.equal((await call(ai, '/api/ai/flashcards', 'token-a', { sourceIds: [src.id], count: 500 })).status, 400)
})
test('assistant: sources-only answers never include general knowledge', async () => {
  const src = await paste()
  reply.output = { blocks: [{ text: 'General idea.', basis: 'general', ref: null, quote: null }], follow_ups: [] }
  const r = await call(ai, '/api/ai/assistant', 'token-a', { mode: 'ask', question: 'Where?', sourceIds: [src.id], sourcesOnly: true })
  assert.equal(r.status, 200); assert.deepEqual(r.blocks, []); assert.equal(r.notFound, true)
})
test("another user's notes, resources and files cannot be used, even by a paying user", async () => {
  const src = await paste()
  const [n] = await t.as(A, `insert into study_notes(course,title,content) values('DSA','Mine','secret') returning id`)
  for (const [kind, body] of [['notes', { course: 'DSA', sourceIds: [src.id] }], ['flashcards', { noteIds: [n.id] }], ['quiz', { noteIds: [n.id] }], ['quiz', { sourceIds: [src.id] }], ['notes', { course: 'DSA', noteIds: [n.id] }], ['assistant', { question: 'x', noteIds: [n.id] }], ['flashcards', { sourceIds: [src.id] }], ['assistant', { question: 'x', sourceIds: [src.id] }]] as const) {
    assert.equal((await call(ai, `/api/ai/${kind}`, 'token-b', body)).status, 404)
  }
  assert.equal(prompts.length, 0)
  const path = `${A}/file.txt`
  await t.as(A, `insert into storage.objects(bucket_id,name) values('study-materials',$1)`, [path]); fake.files.set(`study-materials/${path}`, Buffer.from(TEXT))
  const body = { course: 'DSA', title: 'x', fileName: 'file.txt', storagePath: path }
  assert.equal((await call(sources, '/api/sources', 'token-b', body)).status, 403)
  assert.equal((await call(sources, '/api/sources', 'token-b', { ...body, storagePath: `${B}/../${path}` })).status, 403)
  const ok = await call(sources, '/api/sources', 'token-a', body)
  assert.equal(ok.source.status, 'ready'); assert.equal(ok.source.file_name, 'file.txt')
})
test('a file that cannot be read is removed and nothing is saved', async () => {
  const path = `${A}/bad.pdf`
  await t.as(A, `insert into storage.objects(bucket_id,name) values('study-materials',$1)`, [path]); fake.files.set(`study-materials/${path}`, Buffer.from('nope'))
  const r = await call(sources, '/api/sources', 'token-a', { course: 'DSA', title: 'bad', fileName: 'bad.pdf', storagePath: path })
  assert.equal(r.status, 422); assert.equal(fake.files.has(`study-materials/${path}`), false)
  assert.equal((await t.as(A, `select 1 from study_sources where title='bad'`)).length, 0)
})
test('AI failures return a clear error, no content, and give the request back', async () => {
  const ask = () => call(ai, '/api/ai/assistant', 'token-a', { question: 'Explain saliva' })
  for (const [r, status, code] of [[{ status: 500 }, 502, 'ai_failed'], [{ status: 429 }, 503, 'ai_busy'], [{ status: 401 }, 503, 'ai_not_configured'], [{ raw: 'not json' }, 502, 'ai_failed'], [{ output: {}, finish: 'length' }, 502, 'ai_failed']] as const) {
    reply = r
    const out = await ask()
    assert.equal(out.status, status); assert.equal(out.code, code); assert.ok(out.error); assert.equal(out.blocks, undefined); assert.equal(await used(), 0)
  }
})
test('a missing AI key and a result with the wrong shape both fail clearly', async () => {
  const key = process.env.OPENAI_API_KEY; delete process.env.OPENAI_API_KEY
  try {
    assert.equal((await call(ai, '/api/ai/assistant', 'token-a', { question: 'x' })).code, 'ai_not_configured')
    assert.equal((await call(entitlement, '/api/entitlement', 'token-a')).aiConfigured, false)
  } finally { process.env.OPENAI_API_KEY = key }
  reply = { output: {} }
  assert.equal((await call(ai, '/api/ai/assistant', 'token-a', { question: 'x' })).code, 'ai_failed')
})
test('limits: long input is refused and the daily allowance stops requests', async () => {
  assert.equal((await call(ai, '/api/ai/assistant', 'token-a', { question: 'x'.repeat(4001) })).status, 413)
  assert.equal((await call(ai, '/api/ai/notes', 'token-a', { course: 'DSA', text: 'x'.repeat(300_000) })).status, 413)
  await t.db.query(`insert into ai_usage(user_id,kind) select $1,'notes' from generate_series(1,20)`, [A])
  const r = await call(ai, '/api/ai/assistant', 'token-a', { question: 'x' })
  assert.equal(r.status, 429); assert.equal(r.code, 'daily_limit'); assert.equal(prompts.length, 0)
})

const sent = () => prompts.at(-1).messages.map((m: any) => m.content).join('\n')
const note = async (content: string, uid = A) => (await t.as(uid, `insert into study_notes(course,title,content) values('DSB','My glands note',$1) returning id`, [content]))[0].id
const mcq = (o = {}) => ({ type: 'mcq', question: 'Where does the parotid duct open?', options: ['Opposite the maxillary second molar', 'Floor of mouth', 'Hard palate', 'Lower lip'], answer: 'opposite the maxillary second molar.', key_points: [], explanation: 'The lecture states it.', difficulty: 'easy', basis: 'source', ref: 'P2', quote: QUOTE, ...o })
const short = (o = {}) => mcq({ type: 'short', question: 'Describe the parotid duct opening.', options: [], answer: 'Opposite the maxillary second molar.', key_points: ['Second molar'], ...o })

test('quiz: both types come back with their source; unsupported and malformed questions are dropped', async () => {
  const src = await paste()
  reply.output = { questions: [mcq(), short(), mcq({ question: 'Invented?', quote: 'the duct is exactly nine centimetres long' }), mcq({ question: 'Two the same?', options: ['a', 'A', 'b', 'c'] }), mcq({ question: 'Answer is not an option?', answer: 'Opposite the vomer' }), mcq({ question: 'General?', basis: 'general', ref: null, quote: null })] }
  let r = await call(ai, '/api/ai/quiz', 'token-a', { sourceIds: [src.id], count: 10, sourcesOnly: true })
  assert.equal(r.status, 200); assert.deepEqual(r.questions.map((q: any) => q.type), ['mcq', 'short']); assert.equal(r.dropped, 4)
  assert.equal(r.questions[0].answer, 'Opposite the maxillary second molar'); assert.equal(r.questions[0].options[r.questions[0].answer_index], r.questions[0].answer); assert.equal(r.questions[0].source_ref, 'Lecture 3, Section: Glands')
  assert.ok(sent().includes(QUOTE), 'the passage was sent to the model')
  r = await call(ai, '/api/ai/quiz', 'token-a', { sourceIds: [src.id], count: 10 })
  assert.equal(r.questions.at(-1).basis, 'general')
  reply.output = { questions: [mcq({ quote: 'never said anywhere in this lecture' })] }
  r = await call(ai, '/api/ai/quiz', 'token-a', { sourceIds: [src.id], sourcesOnly: true })
  assert.equal(r.status, 422); assert.equal(r.code, 'no_supported_questions')
  for (const bad of [{ topic: 'x', count: 7 }, { topic: 'x', types: ['essay'] }, {}, { topic: 'x', sourcesOnly: true }]) assert.equal((await call(ai, '/api/ai/quiz', 'token-a', bad)).status, 400)
})
test('a generated quiz can be saved, taken and marked through the API the browser uses', async () => {
  const src = await paste(); reply.output = { questions: [mcq(), short()] }
  const made = await call(ai, '/api/ai/quiz', 'token-a', { sourceIds: [src.id] })
  const { createClient } = await import('@supabase/supabase-js')
  const client = (token: string) => createClient(fake.url, 'k', { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } })
  const mine = client('token-a'), saved = await mine.from('quizzes').insert({ course: 'DSB', title: made.title, difficulty: made.difficulty, questions: made.questions, origin_label: made.origin }).select().single()
  assert.equal(saved.error, null); assert.equal(saved.data.question_count, 2)
  const done = await mine.rpc('submit_quiz_attempt', { p_quiz: saved.data.id, p_answers: [{ choice: made.questions[0].answer_index }, { text: 'molar', mark: 0.5 }] })
  assert.equal(Number(done.data.score), 1.5); assert.equal(done.data.total, 2)
  assert.deepEqual((await client('token-b').from('quizzes').select('*')).data, [])
})
test('saved notes ground every tool, and are cited as the student\'s own note', async () => {
  const id = await note(`## Ducts\nThe ${QUOTE}.`)
  reply.output = { cards: [card({ ref: 'P1' })] }
  const cards = await call(ai, '/api/ai/flashcards', 'token-a', { noteIds: [id] })
  assert.match(cards.cards[0].source_ref, /your note "My glands note"/)
  reply.output = { blocks: [{ text: 'By the second molar.', basis: 'source', ref: 'P1', quote: QUOTE }], follow_ups: [] }
  const answer = await call(ai, '/api/ai/assistant', 'token-a', { question: 'parotid duct?', noteIds: [id] })
  assert.equal(answer.blocks[0].basis, 'source'); assert.match(answer.blocks[0].source_ref, /your note/); assert.ok(sent().includes(QUOTE))
  reply.output = { questions: [mcq({ ref: 'P1' })] }
  assert.match((await call(ai, '/api/ai/quiz', 'token-a', { noteIds: [id] })).questions[0].source_ref, /your note/)
  const six = Array.from({ length: 3 }, () => crypto.randomUUID())
  assert.equal((await call(ai, '/api/ai/quiz', 'token-a', { noteIds: six, sourceIds: six.map(() => crypto.randomUUID()) })).status, 400)
})
test('follow-up questions carry the earlier conversation', async () => {
  reply.output = { blocks: [{ text: 'ok', basis: 'general', ref: null, quote: null }], follow_ups: [] }
  await call(ai, '/api/ai/assistant', 'token-a', { question: 'And the other one?', history: [{ role: 'student', text: 'Tell me about Stensen duct' }, { role: 'assistant', text: 'It drains the parotid.' }] })
  assert.match(sent(), /Stensen duct/); assert.match(sent(), /Never diagnose/)
})
test('with nothing to match on, a long resource is sampled throughout, and the student is told', async () => {
  const body = Array.from({ length: 60 }, (_, i) => `# Part ${i}\n${`marker${i} saliva enamel dentine pulp `.repeat(60)}`).join('\n')
  const { source } = await call(sources, '/api/sources', 'token-a', { course: 'DSA', title: 'Long', text: body })
  reply.output = { questions: [mcq({ basis: 'general', ref: null, quote: null })] }
  const r = await call(ai, '/api/ai/quiz', 'token-a', { sourceIds: [source.id] })
  assert.ok(r.coverage); assert.ok(sent().length < 75_000, String(sent().length))
  assert.match(sent(), /marker0 /); assert.match(sent(), /marker5\d /)
})
test('until the quiz migration is applied, quizzes say so, and nothing is generated or counted', async () => {
  await t.db.exec(`delete from ai_usage; alter table ai_usage drop constraint ai_usage_kind_check, add constraint ai_usage_kind_check check (kind in ('notes','flashcards','assistant'))`)
  try {
    const r = await call(ai, '/api/ai/quiz', 'token-a', { topic: 'saliva' })
    assert.equal(r.status, 503); assert.equal(r.code, 'setup_required'); assert.equal(prompts.length, 0); assert.equal(await used(), 0)
  } finally { await t.db.exec(`alter table ai_usage drop constraint ai_usage_kind_check, add constraint ai_usage_kind_check check (kind in ('notes','flashcards','assistant','quiz'))`) }
})
test('logs hold sizes and timings, never the question, the source text or the answer', async () => {
  const src = await paste(), lines: string[] = [], real = { log: console.log, error: console.error }
  console.log = console.error = (...a: unknown[]) => { lines.push(a.join(' ')) }
  try {
    reply.output = { blocks: [{ text: 'secretanswer', basis: 'general', ref: null, quote: null }], follow_ups: [] }
    await call(ai, '/api/ai/assistant', 'token-a', { question: 'secretquestion', sourceIds: [src.id] })
    reply = { status: 500 }; await call(ai, '/api/ai/assistant', 'token-a', { question: 'secretquestion', sourceIds: [src.id] })
  } finally { Object.assign(console, real) }
  assert.equal(lines.filter(l => l.includes('"ai_request"')).length, 2)
  assert.doesNotMatch(lines.join('\n'), /secretanswer|secretquestion|parotid/)
})
test('AI_MODEL picks the model; a library stops at its limit', async () => {
  reply.output = { blocks: [{ text: 'ok', basis: 'general', ref: null, quote: null }], follow_ups: [] }
  process.env.AI_MODEL = 'some-model'
  try { await call(ai, '/api/ai/assistant', 'token-a', { question: 'x' }) } finally { delete process.env.AI_MODEL }
  assert.equal(prompts.at(-1).model, 'some-model')
  await t.as(B, `insert into study_sources(course,title,kind,status) select 'DSA','t','paste','ready' from generate_series(1,200)`)
  const r = await call(sources, '/api/sources', 'token-b', { course: 'DSA', title: 'x', text: 'y' })
  assert.equal(r.status, 409); assert.equal(r.code, 'library_full')
})

test('a request the student "gives back" themselves still counts; one that really failed does not', async () => {
  reply.output = { blocks: [{ text: 'ok', basis: 'general', ref: null, quote: null }], follow_ups: [] }
  const ask = () => call(ai, '/api/ai/assistant', 'token-a', { question: 'x' })
  await ask(); await ask()
  const ids = await t.as(A, 'select id from ai_usage')
  for (const { id } of ids) assert.equal((await t.as(A, 'select release_ai_usage($1) r', [id]))[0].r, true, 'the database lets the student do this')
  assert.equal(await used(), 0, 'and its own count is fooled')
  assert.equal((await call(entitlement, '/api/entitlement', 'token-a')).usage.usedDay, 2)
  await t.db.query(`insert into ai_usage(user_id,kind) select $1,'notes' from generate_series(1,18)`, [A])
  prompts = []
  const r = await ask()
  assert.equal(r.status, 429); assert.equal(r.code, 'daily_limit'); assert.equal(prompts.length, 0)
  assert.equal((await call(entitlement, '/api/entitlement', 'token-a')).usage.usedDay, 20, 'the refused request is not counted')
  await t.db.query('delete from ai_usage'); reply = { status: 500 }
  assert.equal((await ask()).status, 502)
  assert.equal((await call(entitlement, '/api/entitlement', 'token-a')).usage.usedDay, 0)
})
test('twenty requests at once cannot pass the last place in the allowance', async () => {
  reply.output = { blocks: [{ text: 'ok', basis: 'general', ref: null, quote: null }], follow_ups: [] }
  await t.db.query(`insert into ai_usage(user_id,kind) select $1,'notes' from generate_series(1,19)`, [A])
  const all = await Promise.all(Array.from({ length: 20 }, () => call(ai, '/api/ai/assistant', 'token-a', { question: 'x' })))
  assert.equal(all.filter(r => r.status === 200).length, 1); assert.equal(prompts.length, 1)
})

test('a study plan covers every day asked for, or fails and is not counted', async () => {
  const plan = (n: number) => ({ summary: 's', days: Array.from({ length: n }, () => ({ focus: 'f', tasks: [{ text: 't', minutes: 30 }] })), tips: [] })
  const ask = () => call(ai, '/api/ai/assistant', 'token-a', { mode: 'plan', question: 'exam', days: 14, minutes: 60 })
  reply.output = plan(13); assert.equal((await ask()).code, 'ai_failed'); assert.equal(await used(), 0)
  reply.output = plan(14); assert.equal((await ask()).plan.days.length, 14)
  assert.equal(prompts.at(-1).response_format.json_schema.schema.properties.days.minItems, 14)
})
test('the right option is found by its text, and never by a near miss', async () => {
  const { optionIndex } = await import('../../netlify/lib/study-ai.ts')
  assert.equal(optionIndex(['K−', 'K+', 'Na+', 'Cl−'], 'K+'), 1)
  assert.equal(optionIndex(['K−', 'K+', 'Na+', 'Cl−'], 'K'), -1)
  assert.equal(optionIndex(['Lower lip', 'Hard palate'], 'hard palate.'), 1)
  assert.equal(optionIndex(['Lower lip', 'Hard palate'], 'Vomer'), -1)
})
