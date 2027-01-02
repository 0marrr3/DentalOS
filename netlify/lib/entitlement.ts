import { getStore } from '@netlify/blobs'
import { HttpError, type Session } from './http.ts'

// Square's public plan IDs, production only. Checked here as well as in the database, so a Sandbox
// payment made with a published test card can never unlock AI.
const PLANS = ['SDUBTQXVPFD5F4HOWYQAK2CG', '74WORKETYSJFB5SL2GNV5U77']
const DAY = 86_400_000
export const DAY_LIMIT = 20, MONTH_LIMIT = 200

/** Needs the database's own rule and a paid-up production plan. Students can read these rows but not write them. */
export async function hasStudentPlus({ user, db }: Session): Promise<boolean> {
  const unavailable = () => new HttpError(503, 'entitlement_unavailable', 'Your plan could not be checked. Please try again.')
  const rule = await db.rpc('has_student_plus')
  if (rule.error) throw unavailable()
  if (rule.data !== true) return false
  const { data, error } = await db.from('billing_subscriptions').select('square_plan_variation_id,current_period_end')
    .eq('user_id', user.id).eq('status', 'ACTIVE').eq('initial_payment_verified', true)
  if (error) throw unavailable()
  // The extra day covers a renewal in progress, as in the database rule.
  return data.some(r => PLANS.includes(r.square_plan_variation_id) && Date.parse(r.current_period_end ?? '') + DAY > Date.now())
}

// ---------- allowance ----------
// Students can call the database's release_ai_usage themselves, so a released request is treated as
// free only if this server recorded that it failed. Otherwise a success could be "given back".
const refunds = () => getStore({ name: 'ai-refunds', consistency: 'strong' })

export type Used = { usedDay: number; dayLimit: number; usedMonth: number; monthLimit: number }
export async function usageOf({ user, db }: Session): Promise<Used> {
  const { data, error } = await db.from('ai_usage').select('id,created_at,released_at')
    .gte('created_at', new Date(Date.now() - 30 * DAY).toISOString()).order('created_at', { ascending: false }).limit(1000)
  if (error) throw new HttpError(503, 'entitlement_unavailable', 'Your AI allowance could not be checked. Please try again.')
  let failed = new Set<string>()
  if (data.some(r => r.released_at)) {
    try {
      failed = new Set((await refunds().list({ prefix: `${user.id}/` })).blobs.map(b => b.key.slice(user.id.length + 1)))
    } catch (e) {
      console.error('Refund records unavailable, so released requests are counted:', e instanceof Error ? e.name : 'unknown')
    }
  }
  const counted = data.filter(r => !r.released_at || !failed.has(r.id))
  return {
    usedDay: counted.filter(r => Date.parse(r.created_at) > Date.now() - DAY).length, dayLimit: DAY_LIMIT,
    usedMonth: counted.length, monthLimit: MONTH_LIMIT,
  }
}

/** Gives a failed request back. The database caps how many a student can get in a day. */
export async function giveBack({ user, db }: Session, usageId: string) {
  try {
    await refunds().set(`${user.id}/${usageId}`, '1')
    await db.rpc('release_ai_usage', { p_id: usageId })
  } catch (e) {
    console.error('A failed request could not be given back:', e instanceof Error ? e.name : 'unknown')
  }
}
