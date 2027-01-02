import type { Config } from '@netlify/functions'
import { hasStudentPlus, usageOf } from '../lib/entitlement.ts'
import { authenticate, handle } from '../lib/http.ts'

/** Whether AI is unlocked and how much is left. Payment details live in the billing-status function. */
export default handle(async req => {
  const session = await authenticate(req)
  const [premium, usage] = await Promise.all([hasStudentPlus(session), usageOf(session)])
  return { premium, usage, aiConfigured: Boolean(process.env.OPENAI_API_KEY) }
})
export const config: Config = { path: '/api/entitlement' }
