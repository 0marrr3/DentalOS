// Just enough of Supabase's HTTP API (auth, PostgREST, storage) to run the real supabase-js
// client against the real migrations. Every query runs as the signed-in user under RLS.
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { A, B, type TestDatabase } from './database.ts'

export const TOKENS: Record<string, string> = { 'token-a': A, 'token-b': B }
const EMAILS: Record<string, string> = { 'a@example.com': 'token-a', 'b@example.com': 'token-b' }
const ident = (s: string) => { if (!/^[a-z_]+$/.test(s)) throw new Error(`bad identifier ${s}`); return `"${s}"` }
const OPS: Record<string, string> = { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=' }

const readBody = async (req: IncomingMessage) => { const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer); return Buffer.concat(parts) }

function filters(q: URLSearchParams) {
  const params: unknown[] = [], where: string[] = []
  const one = (col: string, expr: string): string => {
    const [op, ...rest] = expr.split('.'), v = rest.join('.')
    if (op === 'is' && v === 'null') return `${ident(col)} is null`
    if (op === 'in') { params.push(v.slice(1, -1).split(',').map(x => x.replace(/^"|"$/g, ''))); return `${ident(col)}::text = any($${params.length}::text[])` }
    if (!OPS[op]) throw new Error(`unsupported filter ${expr}`)
    params.push(v); return `${ident(col)} ${OPS[op]} $${params.length}`
  }
  for (const [k, v] of q) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue
    if (k === 'or') where.push(`(${v.slice(1, -1).split(',').map(p => { const [c, ...r] = p.split('.'); return one(c, r.join('.')) }).join(' or ')})`)
    else where.push(one(k, v))
  }
  return { params, sql: where.length ? ` where ${where.join(' and ')}` : '' }
}

export async function startFakeSupabase({ db, as }: TestDatabase, port = 0) {
  const files = new Map<string, Buffer>()
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://x'), path = url.pathname, q = url.searchParams
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*' }
    const send = (status: number, body?: unknown) => {
      res.writeHead(status, { ...cors, 'Content-Type': 'application/json' }); res.end(body === undefined ? undefined : JSON.stringify(body))
    }
    if (req.method === 'OPTIONS') return send(200, {})
    const token = (req.headers.authorization ?? '').replace('Bearer ', ''), uid = TOKENS[token] ?? null
    const user = (t: string) => ({ id: TOKENS[t], aud: 'authenticated', role: 'authenticated', email: Object.keys(EMAILS).find(e => EMAILS[e] === t), app_metadata: {}, user_metadata: {}, created_at: '2027-01-01T00:00:00Z' })
    try {
      const body = await readBody(req)
      const json = () => JSON.parse(body.toString() || 'null')
      if (path === '/auth/v1/token') {
        const b = json(), t = EMAILS[b.email] ?? b.refresh_token
        if (!TOKENS[t] || (b.email && b.password !== 'password1')) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
        return send(200, { access_token: t, refresh_token: t, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: user(t) })
      }
      if (path === '/auth/v1/logout') return send(204)
      if (path === '/auth/v1/user') return uid ? send(200, user(token)) : send(401, { msg: 'invalid JWT' })

      if (path.startsWith('/storage/v1/object')) {
        const key = decodeURIComponent(path.replace(/^\/storage\/v1\/object\/(authenticated\/)?/, '')), [bucket, ...r] = key.split('/'), name = r.join('/')
        if (req.method === 'POST') {
          const form = await new Response(new Uint8Array(body), { headers: { 'content-type': req.headers['content-type']! } }).formData()
          const file = [...form.values()].find(v => typeof v !== 'string') as File
          await as(uid, 'insert into storage.objects(bucket_id,name) values($1,$2)', [bucket, name])
          files.set(key, Buffer.from(await file.arrayBuffer()))
          return send(200, { Id: '1', Key: key })
        }
        if (req.method === 'DELETE') {
          const names = json().prefixes as string[]
          const gone = await as(uid, 'delete from storage.objects where bucket_id=$1 and name=any($2::text[]) returning name', [key, names])
          for (const g of gone) files.delete(`${key}/${g.name}`)
          return send(200, gone)
        }
        const ok = await as(uid, 'select 1 from storage.objects where bucket_id=$1 and name=$2', [bucket, name])
        if (!ok.length || !files.has(key)) return send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' })
        res.writeHead(200, { ...cors, 'Content-Type': 'application/octet-stream' }); return res.end(files.get(key))
      }

      if (path === '/functions/v1/billing-status') return send(200, { state: 'none', plan: null, premium: false, can_checkout: false, can_cancel: false, refreshed: true })

      const [, , , name, fn] = path.split('/')
      if (name === 'rpc') {
        const args = json() ?? {}, keys = Object.keys(args)
        const rows = await as(uid, `select public.${ident(fn)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(',')}) r`, keys.map(k => typeof args[k] === 'object' && args[k] ? JSON.stringify(args[k]) : args[k]))
        return send(200, rows[0].r)
      }
      const table = `public.${ident(name)}`, cols = (q.get('select') ?? '*').split(',').map(c => c === '*' ? '*' : ident(c)).join(',')
      const f = filters(q)
      let rows: any[]
      if (req.method === 'HEAD') {
        const [{ n }] = await as(uid, `select count(*)::int n from ${table}${f.sql}`, f.params)
        res.writeHead(200, { ...cors, 'Content-Range': `*/${n}` }); return res.end()
      }
      if (req.method === 'GET') {
        const order = q.get('order')?.split(',').map(o => { const [c, d] = o.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}` }).join(',')
        rows = await as(uid, `select ${cols} from ${table}${f.sql}${order ? ` order by ${order}` : ''} limit ${Math.min(1000, Number(q.get('limit') ?? 1000))} offset ${Number(q.get('offset') ?? 0)}`, f.params)
      } else if (req.method === 'POST') {
        const list = [json()].flat(), keys = [...new Set(list.flatMap(r => Object.keys(r)))].map(ident).join(',')
        const conflict = q.get('on_conflict')
        const up = conflict ? ` on conflict (${ident(conflict)}) do update set ${keys.split(',').map(k => `${k}=excluded.${k}`).join(',')}` : ''
        rows = await as(uid, `insert into ${table} (${keys}) select ${keys} from jsonb_populate_recordset(null::${table}, $1::jsonb)${up} returning ${cols}`, [JSON.stringify(list)])
      } else if (req.method === 'PATCH') {
        const b = json(), keys = Object.keys(b)
        f.params.push(JSON.stringify(b))
        rows = await as(uid, `update ${table} set ${keys.map(k => `${ident(k)} = (jsonb_populate_record(null::${table}, $${f.params.length}::jsonb)).${ident(k)}`).join(',')}${f.sql} returning ${cols}`, f.params)
      } else if (req.method !== 'DELETE') return send(405, {})
      else rows = await as(uid, `delete from ${table}${f.sql} returning ${cols}`, f.params)
      if (req.method !== 'GET' && !String(req.headers.prefer).includes('return=representation')) return send(req.method === 'POST' ? 201 : 204)
      if (String(req.headers.accept).includes('vnd.pgrst.object')) {
        return rows.length === 1 ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'not a single row', details: `The result contains ${rows.length} rows` })
      }
      return send(200, rows)
    } catch (e) {
      const m = (e as Error).message
      return send(/row-level|permission denied/.test(m) ? 403 : 400, { message: m, code: (e as { code?: string }).code ?? 'X' })
    }
  })
  await new Promise<void>(r => server.listen(port, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, files, close: () => { server.closeAllConnections(); server.close() } }
}
