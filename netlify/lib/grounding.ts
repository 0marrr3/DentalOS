// Citations are never taken on trust. The model must quote the passage it used; the
// quote is looked up in the student's text, and anything not found loses its citation.

export type Passage = { id: string; label: string; content: string; fromNote?: boolean }
export type Claim = { basis: 'source' | 'general'; ref: string | null; quote: string | null }
export type Grounded = { basis: 'source' | 'general'; source_ref: string | null; source_quote: string | null; rejected: boolean }

export const GENERAL_MARK = '[General knowledge]'
export const GENERAL_BANNER = '> General knowledge only: no resources were attached. Check this against your lectures.'

const squash = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const MIN_QUOTE = 12

function contains(content: string, quote: string): boolean {
  const parts = quote.split(/…|\.{3}|\[\.\.\.\]/).map(squash).filter(Boolean)
  if (parts.join('').length < MIN_QUOTE) return false
  const hay = squash(content)
  let from = 0
  for (const p of parts) {
    const at = hay.indexOf(p, from)
    if (at < 0) return false
    from = at + p.length
  }
  return true
}

export function ground(claim: Claim, passages: Passage[]): Grounded {
  const general = { basis: 'general' as const, source_ref: null, source_quote: null }
  if (claim.basis !== 'source') return { ...general, rejected: false }
  const quote = (claim.quote ?? '').trim().slice(0, 1000)
  const named = passages.find(p => p.id === claim.ref)
  const hit = quote ? (named && contains(named.content, quote) ? named : passages.find(p => contains(p.content, quote))) : undefined
  if (!hit) return { ...general, rejected: true }
  if (hit.fromNote) {
    // A note can itself hold general knowledge; carry that label (or its citation) through.
    const line = hit.content.split('\n').find(l => contains(l, quote))
    if (line?.includes(GENERAL_MARK)) return { ...general, rejected: false }
    const cited = line && /\[Source: ([^\]]+)\]/.exec(line)?.[1]
    if (!cited && hit.content.includes(GENERAL_BANNER)) return { ...general, rejected: false }
    return { basis: 'source', source_ref: (cited ? `${cited} (via ${hit.label})` : hit.label).slice(0, 400), source_quote: quote, rejected: false }
  }
  return { basis: 'source', source_ref: hit.label.slice(0, 400), source_quote: quote, rejected: false }
}

export const dedupeKey = squash

const STOP = new Set('the and for with from that this are was what which how why does into about your you notes note explain describe compare between difference differences lecture based using their have has can'.split(' '))
export const terms = (q: string) => [...new Set((q.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(w => !STOP.has(w)))]

export const matches = (ps: Passage[], query: string) => terms(query).some(w => ps.some(p => p.content.toLowerCase().includes(w)))

/** Picks passages that fit the budget: all of them, else the most relevant, else an even spread. */
export function selectPassages(all: Passage[], budget: number, query: string): Passage[] {
  const size = (p: Passage) => p.content.length + p.label.length + 20
  if (all.reduce((n, p) => n + size(p), 0) <= budget) return all
  const words = terms(query)
  const docs = all.map(p => p.content.toLowerCase())
  const weights = words.map(w => {
    const df = docs.filter(d => d.includes(w)).length
    return df ? Math.log(1 + all.length / df) : 0
  })
  const ranked = all.map((p, i) => {
    let score = 0
    words.forEach((w, j) => {
      if (!weights[j]) return
      const tf = docs[i].split(w).length - 1
      score += weights[j] * (tf / (tf + 1.5))
    })
    return { p, i, score }
  })
  if (ranked.some(r => r.score > 0)) ranked.sort((a, b) => b.score - a.score || a.i - b.i)
  else {
    // Nothing to match on: take evenly spaced passages, so every chosen resource is represented.
    const fits = Math.max(1, Math.floor(budget / (all.reduce((n, p) => n + size(p), 0) / all.length)))
    const step = Math.max(1, all.length / fits), spread = new Set(Array.from({ length: fits }, (_, k) => Math.floor(k * step)))
    ranked.sort((a, b) => Number(spread.has(b.i)) - Number(spread.has(a.i)) || a.i - b.i)
  }
  const chosen: typeof ranked = []
  let used = 0
  for (const r of ranked) {
    if (used + size(r.p) > budget) continue
    chosen.push(r); used += size(r.p)
  }
  return chosen.sort((a, b) => a.i - b.i).map(r => r.p)
}
