// The database as it was before the billing migration: its own rule accepts Sandbox payments,
// so the server has to refuse them too.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { A, createDatabase, type TestDatabase } from './support/database.ts'
import { startFakeSupabase } from './support/fake-supabase.ts'

const SANDBOX = '2JA55XYYNHBEOUDI5QZEKWIV', PRODUCTION = 'SDUBTQXVPFD5F4HOWYQAK2CG'
let t: TestDatabase, fake: Awaited<ReturnType<typeof startFakeSupabase>>, hasStudentPlus: () => Promise<boolean>
before(async () => {
  t = await createDatabase({ hardened: false }); fake = await startFakeSupabase(t)
  process.env.SUPABASE_URL = fake.url
  const { authenticate } = await import('../../netlify/lib/http.ts'), lib = await import('../../netlify/lib/entitlement.ts')
  hasStudentPlus = async () => lib.hasStudentPlus(await authenticate(new Request('http://site', { headers: { Authorization: 'Bearer token-a' } })))
})
after(() => fake.close())
const subscribe = async (variation: string, periodEnd: string | null) => {
  await t.db.query('delete from billing_subscriptions')
  await t.db.query(`insert into billing_subscriptions(user_id,account_email,plan_name,square_plan_variation_id,status,initial_payment_verified,current_period_end)
    values($1,'a','monthly',$2,'ACTIVE',true, now() + $3::interval)`, [A, variation, periodEnd])
}
test('a Sandbox payment satisfies the old database rule but does not unlock AI', async () => {
  await subscribe(SANDBOX, '20 days')
  assert.equal((await t.as(A, 'select has_student_plus() r'))[0].r, true)
  assert.equal(await hasStudentPlus(), false)
})
test('a production plan unlocks only inside a period that was paid for', async () => {
  for (const [left, expected] of [['20 days', true], ['-12 hours', true], ['-2 days', false], [null, false]] as const) {
    await subscribe(PRODUCTION, left)
    assert.equal(await hasStudentPlus(), expected, String(left))
  }
})
