import { MAX_FILE_BYTES, extract, plain, type Extraction, type Kind } from './extract.ts'
import { COURSES, HttpError, handle, oneOf, readJson, str, type Authenticate } from './http.ts'

const BUCKET = 'study-materials'
const MAX_RESOURCES = 200
const KINDS: Record<string, Exclude<Kind, 'paste'>> = { pdf: 'pdf', docx: 'docx', txt: 'txt', md: 'md', markdown: 'md' }

/** Turns an uploaded file (already in the user's private folder) or pasted text into a readable resource. */
export const createSourcesHandler = (authenticate: Authenticate) => handle(async req => {
  if (req.method !== 'POST') throw new HttpError(405, 'invalid', 'Use POST.')
  const { user, db } = await authenticate(req)
  const body = await readJson(req, 1_500_000)
  const course = oneOf(body.course, COURSES, 'Course')
  const title = str(body, 'title', 200, 'Title', true)
  const path = str(body, 'storagePath', 600, 'File')
  const { count, error: countError } = await db.from('study_sources').select('id', { count: 'exact', head: true })
  if (countError) throw new Error(countError.message)
  if ((count ?? 0) >= MAX_RESOURCES) throw new HttpError(409, 'library_full', `Your library is full (${MAX_RESOURCES} resources). Delete one you no longer need first.`)
  let kind: Kind = 'paste', fileName: string | null = null, size: number | null = null
  let result: Extraction
  if (path) {
    if (!path.startsWith(`${user.id}/`) || path.includes('..')) throw new HttpError(403, 'forbidden', 'That file is not in your library.')
    fileName = str(body, 'fileName', 255, 'File name', true)
    const k = KINDS[fileName.split('.').pop()?.toLowerCase() ?? '']
    if (!k) throw new HttpError(415, 'unsupported', 'Use a PDF, Word (.docx), text or Markdown file.')
    kind = k
    const { data: file, error } = await db.storage.from(BUCKET).download(path)
    if (error || !file) throw new HttpError(404, 'not_found', 'The uploaded file was not found. Please upload it again.')
    size = file.size
    try {
      if (size > MAX_FILE_BYTES) throw new HttpError(413, 'too_long', 'Files can be up to 25 MB.')
      result = await extract(k, new Uint8Array(await file.arrayBuffer()))
    } catch (e) {
      await db.storage.from(BUCKET).remove([path])
      throw e
    }
  } else {
    result = plain(str(body, 'text', 400_000, 'Text', true))
  }
  const { data: source, error } = await db.from('study_sources').insert({
    course, title, kind, file_name: fileName, storage_path: path || null, byte_size: size, page_count: result.pageCount,
    char_count: result.chunks.reduce((n, c) => n + c.content.length, 0), status: result.status, status_detail: result.detail,
  }).select().single()
  if (error) {
    if (path) await db.storage.from(BUCKET).remove([path])
    throw new Error(error.message)
  }
  for (let i = 0; i < result.chunks.length; i += 300) {
    const rows = result.chunks.slice(i, i + 300).map((c, j) => ({ ...c, source_id: source.id, seq: i + j }))
    const { error: e } = await db.from('study_source_chunks').insert(rows)
    if (e) {
      // Never leave a resource that looks ready but is missing text.
      await db.from('study_sources').delete().eq('id', source.id)
      if (path) await db.storage.from(BUCKET).remove([path])
      throw new Error(e.message)
    }
  }
  return { source }
})
