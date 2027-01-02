import { HttpError } from './http.ts'

export type Kind = 'pdf' | 'docx' | 'txt' | 'md' | 'paste'
export type Chunk = { page: number | null; label: string; content: string }
export type Extraction = { status: 'ready' | 'partial' | 'needs_ocr'; detail: string | null; pageCount: number | null; chunks: Chunk[] }

export const MAX_FILE_BYTES = 25 * 1024 * 1024
const MAX_UNPACKED_BYTES = 150 * 1024 * 1024
const MAX_PAGES = 800
const MAX_TOTAL_CHARS = 2_000_000
const CHUNK = 1800
// A page with fewer readable characters than this is an image, a divider or blank.
const MIN_PAGE_CHARS = 25

const clean = (s: string) => s.replaceAll('\u0000', '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
const readable = (s: string) => (s.match(/[\p{L}\p{N}]/gu) ?? []).length

export function splitText(text: string, size = CHUNK): string[] {
  const out: string[] = []
  let rest = text.trim()
  while (rest.length > size) {
    const head = rest.slice(0, size)
    const min = size / 2
    let cut = head.lastIndexOf('\n\n')
    if (cut < min) cut = head.lastIndexOf('\n')
    if (cut < min) { const s = head.lastIndexOf('. '); cut = s < min ? -1 : s + 1 }
    if (cut < min) cut = head.lastIndexOf(' ')
    if (cut < min) cut = size
    out.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) out.push(rest)
  return out
}

const finish = (chunks: Chunk[], pageCount: number | null, detail: string | null): Extraction => {
  let total = 0
  const kept = chunks.filter(c => (total += c.content.length) <= MAX_TOTAL_CHARS)
  const cut = kept.length < chunks.length ? `This resource is very long, so text after ${kept.at(-1)?.label} was left out.` : null
  const all = [detail, cut].filter(Boolean).join(' ') || null
  return { status: all ? 'partial' : 'ready', detail: all, pageCount, chunks: kept }
}

const listPages = (pages: number[]) => pages.slice(0, 15).join(', ') + (pages.length > 15 ? ` and ${pages.length - 15} more` : '')

async function pdf(bytes: Uint8Array): Promise<Extraction> {
  const { getDocumentProxy, extractText } = await import('unpdf')
  let pages: string[]
  try {
    const doc = await getDocumentProxy(bytes)
    if (doc.numPages > MAX_PAGES) throw new HttpError(413, 'too_long', `This PDF has ${doc.numPages} pages; the limit is ${MAX_PAGES}. Split it and upload the parts.`)
    pages = (await extractText(doc, { mergePages: false })).text.map(clean)
  } catch (e) {
    if (e instanceof HttpError) throw e
    if (e instanceof Error && /password/i.test(`${e.name} ${e.message}`)) {
      throw new HttpError(422, 'encrypted', 'This PDF is password-protected. Remove the password and upload it again.')
    }
    throw new HttpError(422, 'unreadable', 'This PDF could not be opened. It may be damaged.')
  }
  const empty: number[] = []
  const chunks: Chunk[] = []
  pages.forEach((text, i) => {
    if (readable(text) < MIN_PAGE_CHARS) { empty.push(i + 1); return }
    for (const content of splitText(text)) chunks.push({ page: i + 1, label: `Page ${i + 1}`, content })
  })
  if (!chunks.length) {
    return { status: 'needs_ocr', pageCount: pages.length, chunks: [], detail: 'No readable text was found. This looks like a scanned or image-only PDF, so it needs OCR (text recognition) before DentalOS can use it.' }
  }
  return finish(chunks, pages.length, empty.length
    ? `No readable text on ${empty.length} of ${pages.length} pages (${listPages(empty)}). They may be scans, diagrams or blank; those pages are not used.` : null)
}

/** Splits Markdown-style text at its headings so references can name a section. */
export function bySection(text: string, fallback: (n: number) => string): Chunk[] {
  const sections: { heading: string; body: string[] }[] = [{ heading: '', body: [] }]
  for (const line of clean(text).split('\n')) {
    const h = /^#{1,4}\s+(.+)$/.exec(line)?.[1]?.replace(/[*_`#]/g, '').trim()
    if (h) sections.push({ heading: h.slice(0, 120), body: [h] })
    else sections.at(-1)!.body.push(line)
  }
  const chunks: Chunk[] = []
  let n = 0
  for (const s of sections) {
    for (const content of splitText(s.body.join('\n'))) {
      n++
      chunks.push({ page: null, label: s.heading ? `Section: ${s.heading}` : fallback(n), content })
    }
  }
  return chunks
}

/** Unpacked size a .docx (a zip file) declares, so a tiny file cannot unpack into gigabytes. */
export function unpackedSize(bytes: Uint8Array): number {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (end < 0 || end + 22 > b.length) return Infinity
  let at = b.readUInt32LE(end + 16), total = 0
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) return Infinity
    total += b.readUInt32LE(at + 24)
    at += 46 + b.readUInt16LE(at + 28) + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32)
  }
  return total
}

async function docx(bytes: Uint8Array): Promise<Extraction> {
  const size = unpackedSize(bytes)
  if (size === Infinity) throw new HttpError(422, 'unreadable', 'This Word document could not be opened. Re-save it as .docx and try again.')
  if (size > MAX_UNPACKED_BYTES) throw new HttpError(413, 'too_long', 'This Word document is too large once opened. Split it and upload the parts.')
  const mammoth = (await import('mammoth')).default
  let html: string
  try {
    const noImages = mammoth.images.imgElement(async () => ({ src: '' }))
    html = (await mammoth.convertToHtml({ buffer: Buffer.from(bytes) }, { convertImage: noImages })).value
  } catch {
    throw new HttpError(422, 'unreadable', 'This Word document could not be opened. Re-save it as .docx and try again.')
  }
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" }
  const text = html
    .replace(/<h([1-4])[^>]*>/g, (_m, l: string) => `\n\n${'#'.repeat(Number(l))} `)
    .replace(/<li[^>]*>/g, '\n- ').replace(/<\/t[dh]>/g, ' | ')
    .replace(/<br[^>]*>|<\/(p|h\d|tr|ul|ol|table)>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_m, k: string) => entities[k])
  if (readable(text) < MIN_PAGE_CHARS) {
    return { status: 'needs_ocr', pageCount: null, chunks: [], detail: 'No readable text was found. This document seems to contain only images, so it needs OCR (text recognition) before DentalOS can use it.' }
  }
  return finish(bySection(text, n => `Part ${n}`), null, null)
}

export function plain(text: string): Extraction {
  if (!readable(text)) throw new HttpError(422, 'unreadable', 'There is no readable text here.')
  return finish(bySection(text, n => `Part ${n}`), null, null)
}

export async function extract(kind: Exclude<Kind, 'paste'>, bytes: Uint8Array): Promise<Extraction> {
  if (!bytes.length) throw new HttpError(422, 'unreadable', 'This file is empty.')
  if (bytes.length > MAX_FILE_BYTES) throw new HttpError(413, 'too_long', 'Files can be up to 25 MB.')
  const magic = Buffer.from(bytes.slice(0, 1024)).toString('latin1')
  if (kind === 'pdf') {
    if (!magic.includes('%PDF')) throw new HttpError(422, 'unreadable', 'This file is not a PDF.')
    return pdf(bytes)
  }
  if (kind === 'docx') {
    if (!magic.startsWith('PK')) throw new HttpError(422, 'unreadable', 'This is not a .docx file. Older .doc files need to be re-saved as .docx.')
    return docx(bytes)
  }
  if (/^(%PDF|PK)/.test(magic)) throw new HttpError(422, 'unreadable', 'This is not a text file.')
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { text = new TextDecoder(magic.startsWith('\xff\xfe') ? 'utf-16le' : 'windows-1252').decode(bytes) }
  return plain(text)
}
