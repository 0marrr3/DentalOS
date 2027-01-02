// 3D teeth and the Anatomy Lab: only a paid-up Student Plus account gets the content, and none of it is published.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { TOPICS } from '../../netlify/lab/anatomy.ts'
import { TEETH } from '../../netlify/lab/teeth.ts'
import { A, B, createDatabase, type TestDatabase } from './support/database.ts'
import { startFakeSupabase } from './support/fake-supabase.ts'

let t: TestDatabase, fake: Awaited<ReturnType<typeof startFakeSupabase>>, lab: (req: Request) => Promise<Response>
before(async () => {
  t = await createDatabase(); fake = await startFakeSupabase(t)
  process.env.SUPABASE_URL = fake.url
  lab = (await import('../../netlify/functions/lab.mts')).default
})
after(() => fake.close())
const get = (item: string, token?: string) => lab(new Request(`http://site/api/lab/${item}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }))
const ITEMS = ['teeth', 'anatomy', 'plates/skull-inferior']

test('without a sign-in or a paid-up plan, nothing is sent', async () => {
  for (const item of ITEMS) for (const token of [undefined, 'forged']) assert.equal((await get(item, token)).status, 401, item)
  const refused = async (why: string) => { for (const item of ITEMS) {
    const res = await get(item, 'token-a'), body = await res.text()
    assert.equal(res.status, 402, `${why}: ${item}`); assert.equal(JSON.parse(body).code, 'premium_required'); assert.ok(body.length < 200)
  } }
  await t.setPlan(B, 'ACTIVE', true); await refused('someone else pays')
  for (const [s, v, left] of [['PENDING', true, '20 days'], ['ACTIVE', false, '20 days'], ['ACTIVE', true, '-3 days'], ['CANCELED', true, '20 days'], ['REFUNDED', true, '20 days']] as const) {
    await t.setPlan(A, s, v, left); await refused(`${s}/${v}/${left}`)
  }
})
test('with Student Plus, the teeth, the lab and every picture are sent, and never cached', async () => {
  await t.setPlan(A, 'ACTIVE', true)
  assert.equal((await (await get('teeth', 'token-a')).json()).teeth.length, TEETH.length)
  assert.deepEqual((await (await get('anatomy', 'token-a')).json()).topics, JSON.parse(JSON.stringify(TOPICS)))
  for (const img of new Set(TOPICS.flatMap(t => t.views.map(v => v.img)))) {
    const res = await get(`plates/${img}`, 'token-a')
    assert.equal(res.status, 200, img); assert.equal(res.headers.get('content-type'), 'image/webp'); assert.equal(res.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), readFileSync(`netlify/lab/plates/${img}.webp`))
  }
  for (const item of ['', 'plates/', 'plates/nope', 'plates/..%2Fteeth', 'plates/skull-inferior.webp']) assert.equal((await get(item, 'token-a')).status, 404, item)
})
test('no paid content is in the published folder', () => {
  const files = readdirSync('public', { recursive: true }).map(String)
  assert.deepEqual(files.filter(f => /\.webp$|^anatomy\//.test(f)), [])
  const shipped = files.filter(f => /\.(js|html|css)$/.test(f)).map(f => readFileSync(`public/${f}`, 'utf8')).join('\n')
  for (const note of [...TEETH.map(t => t.about), ...TOPICS.flatMap(t => t.views.flatMap(v => v.pins.map(p => String(p[3]))))]) assert.ok(!shipped.includes(note), note)
})
test('both pages wait behind the locked page, and the door is told about page and account changes', () => {
  const html = readFileSync('public/index.html', 'utf8'), app = readFileSync('public/app.js', 'utf8')
  for (const page of ['teeth', 'anatomy']) { assert.ok(html.includes(`<div id="${page}gate"></div>`)); assert.match(html, new RegExp(`<div id="${page}body" hidden>`)) }
  assert.match(app, /window\.Plus\?\.onPage\(p\)/); assert.equal(app.match(/window\.Plus\?\.onSession\(\)/g)!.length, 2)
  const policy = readFileSync('netlify.toml', 'utf8')
  assert.match(policy, /img-src 'self' data: blob:;/); assert.match(policy, /included_files = \["netlify\/lab\/plates\/\*\.webp"\]/)
})
