import assert from 'node:assert/strict'
import { test } from 'node:test'
import JSZip from 'jszip'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { extract, plain, splitText, unpackedSize } from '../../netlify/lib/extract.ts'

async function makePdf(pages: string[]) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica)
  for (const t of pages) { const p = doc.addPage(); if (t) p.drawText(t, { x: 40, y: 700, size: 11, font }) }
  return new Uint8Array(await doc.save())
}
async function makeDocx(body: string) {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`)
  return zip.generateAsync({ type: 'uint8array' })
}
const code = (c: string) => (e: unknown) => (e as { code: string }).code === c

test('PDF text keeps its page numbers, and unreadable pages are reported', async () => {
  const r = await extract('pdf', await makePdf(['The parotid duct opens opposite the upper second molar.', '', 'The hard palate is formed by the maxilla and palatine bones.']))
  assert.equal(r.status, 'partial'); assert.equal(r.pageCount, 3)
  assert.deepEqual(r.chunks.map(c => c.label), ['Page 1', 'Page 3'])
  assert.match(r.chunks[0].content, /parotid duct/); assert.match(r.detail!, /1 of 3 pages \(2\)/)
})
test('a PDF without text is flagged for OCR, with no invented text', async () => {
  const r = await extract('pdf', await makePdf(['', '']))
  assert.equal(r.status, 'needs_ocr'); assert.deepEqual(r.chunks, []); assert.match(r.detail!, /OCR/)
})
test('DOCX keeps headings as section references', async () => {
  const r = await extract('docx', await makeDocx('<w:p><w:r><w:t>Introduction to the salivary glands &amp; ducts.</w:t></w:r></w:p>'))
  assert.equal(r.status, 'ready'); assert.match(r.chunks[0].content, /glands & ducts/)
})
test('Markdown sections, damaged files, disguised files and empty files', async () => {
  assert.deepEqual(plain('# Tongue\nPapillae\n## Nerves\nLingual nerve').chunks.map(c => c.label), ['Section: Tongue', 'Section: Nerves'])
  const bytes = (s: string) => new TextEncoder().encode(s)
  await assert.rejects(extract('pdf', bytes('hello')), code('unreadable'))
  await assert.rejects(extract('pdf', bytes('%PDF-1.7 broken')), code('unreadable'))
  await assert.rejects(extract('docx', bytes('PK broken')), code('unreadable'))
  await assert.rejects(extract('txt', bytes('%PDF-1.7')), code('unreadable'))
  await assert.rejects(extract('txt', new Uint8Array()), code('unreadable'))
})
test('long text splits without losing words', () => {
  const t = Array.from({ length: 900 }, (_, i) => `word${i}`).join(' '), parts = splitText(t)
  assert.ok(parts.every(p => p.length <= 1800)); assert.equal(parts.join(' '), t)
})

test('a Word file that would unpack to a huge size is refused before it is opened', async () => {
  const zip = new JSZip(); zip.file('word/document.xml', 'x'.repeat(1000))
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  assert.equal(unpackedSize(bytes), 1000)
  // Claim 1 GB in the zip directory, as a zip bomb would.
  const b = Buffer.from(bytes); b.writeUInt32LE(1 << 30, b.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 24)
  await assert.rejects(extract('docx', new Uint8Array(b)), /too large/)
  assert.equal(unpackedSize(new Uint8Array([1, 2, 3])), Infinity)
})
