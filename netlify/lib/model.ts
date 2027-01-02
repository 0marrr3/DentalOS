import OpenAI from 'openai'
import { HttpError } from './http.ts'

// Must be a model the configured provider offers. AI_MODEL overrides it without a code change.
const DEFAULT_MODEL = 'gpt-5.4-mini'
// Functions stop at 60 s; give up before that so the student gets a clear message.
const TIMEOUT_MS = 50_000

export type Complete = (args: { name: string; schema: Record<string, unknown>; system: string; user: string; maxTokens: number }) => Promise<unknown>

export const complete: Complete = async ({ name, schema, system, user, maxTokens }) => {
  let client: OpenAI
  try {
    // Key and base URL come from Netlify AI Gateway, or from an OPENAI_API_KEY set on the project.
    client = new OpenAI({ timeout: TIMEOUT_MS, maxRetries: 0 })
  } catch {
    throw new HttpError(503, 'ai_not_configured', 'AI is not set up on this site yet: turn on Netlify AI features for the project, or set OPENAI_API_KEY. Nothing was generated.')
  }
  const model = process.env.AI_MODEL?.trim() || DEFAULT_MODEL, started = Date.now()
  // Sizes and timings only: never the student's text, the prompt or the answer.
  const log = (result: string, extra = {}) => console.log(JSON.stringify({ event: 'ai_request', tool: name, model, result, ms: Date.now() - started, ...extra }))
  let choice
  try {
    const res = await client.chat.completions.create({
      model,
      reasoning_effort: 'low',
      max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    })
    choice = res.choices?.[0]
    log(choice?.finish_reason ?? 'empty', { in: res.usage?.prompt_tokens, out: res.usage?.completion_tokens })
  } catch (e) {
    const status = e instanceof OpenAI.APIError ? e.status : undefined
    log('error', { status: status ?? (e instanceof Error ? e.name : 'unknown') })
    if (e instanceof OpenAI.APIConnectionTimeoutError) throw new HttpError(504, 'ai_timeout', 'The AI took too long. Try fewer pages or a smaller request.')
    if (status === 401 || status === 403) throw new HttpError(503, 'ai_not_configured', 'The AI service rejected this site\'s credentials. Nothing was generated.')
    if (status === 404) throw new HttpError(503, 'ai_not_configured', 'The AI model set for this site is not available. Check AI_MODEL. Nothing was generated.')
    if (status === 429) throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please wait a minute and try again.')
    throw new HttpError(502, 'ai_failed', 'The AI service could not complete this. Please try again.')
  }
  if (choice?.finish_reason === 'length') throw new HttpError(502, 'ai_failed', 'The result was too long to finish. Try fewer pages or a narrower topic.')
  if (choice?.message.refusal) throw new HttpError(422, 'ai_refused', 'The AI declined this request. Try rewording it.')
  try {
    return JSON.parse(choice?.message.content ?? '')
  } catch {
    throw new HttpError(502, 'ai_failed', 'The AI returned an unusable answer. Please try again.')
  }
}
