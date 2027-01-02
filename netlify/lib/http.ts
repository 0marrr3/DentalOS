import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

// Both values are public (the browser ships them too). Access is enforced by row level
// security with the signed-in user's own token; no service-role key is used here.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://znbwzhycrkqhctpbexff.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_LL0An4IxlL6OamZbq43WVA_s6iI5gc-'

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message)
  }
}

export type Session = { user: Pick<User, 'id'>; db: SupabaseClient }
export type Authenticate = (req: Request) => Promise<Session>

export const authenticate: Authenticate = async req => {
  const token = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1]
  if (!token) throw new HttpError(401, 'unauthenticated', 'Please sign in first.')
  const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'unauthenticated', 'Your session has expired. Please sign in again.')
  return { user: data.user, db }
}

export async function readJson(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw new HttpError(413, 'too_long', 'That is too much text for one request. Shorten it or save it as a resource first.')
  }
  try {
    const body: unknown = JSON.parse(text)
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>
  } catch { /* handled below */ }
  throw new HttpError(400, 'invalid', 'The request was not valid.')
}

export function handle(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request): Promise<Response> => {
    const headers = { 'Cache-Control': 'private, no-store' }
    try {
      const out = await fn(req)
      return out instanceof Response ? out : Response.json(out, { headers })
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message, code: e.code, ...e.extra }, { status: e.status, headers })
      console.error('Unhandled error', e instanceof Error ? e.message : 'unknown')
      return Response.json({ error: 'Something went wrong. Please try again.', code: 'server_error' }, { status: 500, headers })
    }
  }
}

// --- input validation -------------------------------------------------------
export function str(body: Record<string, unknown>, key: string, max: number, label: string, required = false): string {
  const v = body[key]
  if (v === undefined || v === null || v === '') {
    if (required) throw new HttpError(400, 'invalid', `${label} is required.`)
    return ''
  }
  if (typeof v !== 'string') throw new HttpError(400, 'invalid', `${label} is not valid.`)
  const s = v.replaceAll('\u0000', '').trim()
  if (required && !s) throw new HttpError(400, 'invalid', `${label} is required.`)
  if (s.length > max) throw new HttpError(413, 'too_long', `${label} is too long (${s.length.toLocaleString('en')} characters; the limit is ${max.toLocaleString('en')}).`)
  return s
}

export function oneOf<T extends string | number>(v: unknown, options: readonly T[], label: string, fallback?: T): T {
  if (v === undefined && fallback !== undefined) return fallback
  if (!options.includes(v as T)) throw new HttpError(400, 'invalid', `${label} is not valid.`)
  return v as T
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function uuids(v: unknown, max: number, label: string): string[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !UUID.test(x))) throw new HttpError(400, 'invalid', `${label} is not valid.`)
  const ids = [...new Set(v as string[])]
  if (ids.length > max) throw new HttpError(400, 'invalid', `Choose at most ${max} resources at a time.`)
  return ids
}
/** Saved codes. Students see the names. */
export const COURSES = ['DSA', 'DSB'] as const
export const COURSE_NAMES = { DSA: 'Physiology', DSB: 'Anatomy' } as const
