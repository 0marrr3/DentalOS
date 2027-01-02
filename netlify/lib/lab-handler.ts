import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { TOPICS } from '../lab/anatomy.ts'
import { TEETH } from '../lab/teeth.ts'
import { hasStudentPlus } from './entitlement.ts'
import { type Authenticate, handle, HttpError } from './http.ts'

const PLATES = new Set(TOPICS.flatMap(t => t.views.map(v => v.img)))

/** The 3D teeth and the Anatomy Lab: everything in netlify/lab, for Student Plus only. */
export const createLabHandler = (authenticate: Authenticate) => handle(async req => {
  if (!await hasStudentPlus(await authenticate(req))) throw new HttpError(402, 'premium_required', '3D teeth and the Anatomy Lab are part of Student Plus.')
  const item = new URL(req.url).pathname.replace(/^\/api\/lab\//, '')
  if (item === 'teeth') return { teeth: TEETH }
  if (item === 'anatomy') return { topics: TOPICS }
  const plate = /^plates\/([a-z-]+)$/.exec(item)?.[1]
  // Only names from the list, so the address can never point at another file.
  if (!plate || !PLATES.has(plate)) throw new HttpError(404, 'not_found', 'That is not in the lab.')
  return new Response(new Uint8Array(await readFile(resolve('netlify/lab/plates', `${plate}.webp`))), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' } })
})
