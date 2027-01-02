import { DAY_LIMIT, MONTH_LIMIT, giveBack, hasStudentPlus, usageOf } from './entitlement.ts'
import { HttpError, handle, readJson, type Authenticate } from './http.ts'
import type { Complete } from './model.ts'
import { prepareAssistant, prepareFlashcards, prepareNotes, prepareQuiz } from './study-ai.ts'

const ROUTES = { notes: prepareNotes, flashcards: prepareFlashcards, quiz: prepareQuiz, assistant: prepareAssistant }

const locked = () => new HttpError(402, 'premium_required', 'AI tools are part of Student Plus.')
const dailyLimit = () => new HttpError(429, 'daily_limit', `You have used all ${DAY_LIMIT} AI requests for the last 24 hours. Try again later.`)
const monthlyLimit = () => new HttpError(429, 'monthly_limit', `You have used all ${MONTH_LIMIT} AI requests for the last 30 days.`)

export const createAiHandler = (authenticate: Authenticate, complete: Complete) => handle(async req => {
  const kind = new URL(req.url).pathname.split('/').pop() as keyof typeof ROUTES
  if (!Object.hasOwn(ROUTES, kind)) throw new HttpError(404, 'not_found', 'Not found.')
  if (req.method !== 'POST') throw new HttpError(405, 'invalid', 'Use POST.')
  const session = await authenticate(req)
  if (!await hasStudentPlus(session)) throw locked()

  const run = await ROUTES[kind](session, await readJson(req, 250_000))

  // The database records the request first, one at a time per student, so parallel requests cannot slip past.
  const { data, error } = await session.db.rpc('consume_ai_usage', { p_kind: kind })
  const claim = data as { allowed: boolean; reason?: string; usage_id: string } | null
  // The database does not know this kind of request yet: its migration has not been applied.
  if (error?.code === '23514') throw new HttpError(503, 'setup_required', 'This tool needs a DentalOS database update before it can be used. Nothing was generated.')
  if (error || !claim) throw new HttpError(503, 'entitlement_unavailable', 'Your AI allowance could not be checked. Please try again.')
  if (claim.allowed !== true) throw claim.reason === 'daily_limit' ? dailyLimit() : claim.reason === 'monthly_limit' ? monthlyLimit() : locked()
  try {
    const usage = await usageOf(session)
    if (usage.usedDay > DAY_LIMIT) throw dailyLimit()
    if (usage.usedMonth > MONTH_LIMIT) throw monthlyLimit()
    return { ...await run(complete), usage }
  } catch (e) {
    await giveBack(session, claim.usage_id)
    if (e instanceof TypeError) throw new HttpError(502, 'ai_failed', 'The AI returned an unusable answer. Please try again.')
    throw e
  }
})
