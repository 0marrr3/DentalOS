// Study notes, resources, flashcards, quizzes, AI tutor and progress. The plan itself is in billing.js.
// Reads and writes go straight to Supabase under row level security; AI, file reading and plan
// checks go through /api/*. `supabaseClient`, `currentUser`, `navigate` and `notify` live in app.js.
window.Study = (() => {
  const $ = id => document.getElementById(id)
  const esc = (s = '') => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  const day = s => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  const GENERAL_MARK = '[General knowledge]'
  const GENERAL_BANNER = '> General knowledge only: no resources were attached. Check this against your lectures.'
  const TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown' }
  const STYLE = { recall: 'Recall', cloze: 'Fill the gap', clinical: 'Clinical' }
  const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
  const MAX_ITEMS = 5, NEEDS_TABLE = ['PGRST205', '42P01']
  const fresh = () => ({ loaded: false, error: '', notes: [], sources: [], decks: [], cards: [], reviews: [], ent: null, entError: '', quizzes: [], attempts: [], quizState: 'loading', tab: 'notes', course: 'all', q: '', mode: 'ask', thread: [], ctx: { ids: [], sourcesOnly: false, from: '', to: '' }, asking: null, days: 7, minutes: 60 })
  let st = fresh(), page = 'home'

  // ---------- data ----------
  const must = ({ data, error }) => {
    if (error) throw Object.assign(new Error(/fetch|network|load failed/i.test(error.message) ? 'You seem to be offline. Check your connection and try again.' : 'That did not work: ' + error.message), { cause: error })
    return data
  }
  async function all(table, cols, order, asc = false) {
    const out = []
    for (let at = 0; ; at += 500) {
      const rows = must(await supabaseClient.from(table).select(cols).order(order, { ascending: asc }).order('id').range(at, at + 499))
      out.push(...rows)
      if (rows.length < 500) return out
    }
  }
  async function api(path, body, signal) {
    const { data } = await supabaseClient.auth.getSession()
    if (!data.session) throw new Error('Please sign in again.')
    let res
    try {
      res = await fetch(path, { method: body ? 'POST' : 'GET', signal, headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) })
    } catch (e) {
      if (e.name === 'AbortError') throw e
      throw new Error('Could not reach DentalOS. Check your connection and try again.')
    }
    const json = await res.json().catch(() => null)
    if (!res.ok || !json) {
      const error = new Error(json?.error || (res.status === 504 || res.status === 502 ? 'That took too long. Try a smaller request.' : 'The server could not answer. Please try again.'))
      error.code = json?.code || 'no_answer'
      if (error.code === 'premium_required') loadPlan()
      throw error
    }
    if (json.usage && st.ent) st.ent.usage = json.usage
    return json
  }
  async function loadAll() {
    const uid = currentUser.id
    try {
      const week = new Date(Date.now() - 7 * 864e5).toISOString()
      const [notes, sources, decks, cards, reviews] = await Promise.all([
        all('study_notes', '*', 'updated_at'), all('study_sources', '*', 'created_at'), all('flashcard_decks', '*', 'created_at'), all('flashcards', 'id,deck_id,due_at', 'due_at', true),
        supabaseClient.from('flashcard_reviews').select('rating,reviewed_at').gte('reviewed_at', week).order('reviewed_at', { ascending: false }).limit(1000).then(must)])
      if (currentUser?.id !== uid) return
      Object.assign(st, { notes, sources, decks, cards, reviews, loaded: true, error: '' })
    } catch (e) { if (currentUser?.id !== uid) return; st.error = e.message }
    render()
  }
  /** Separate from the rest: these tables may not exist yet, and that must not break notes and cards. */
  async function loadQuizzes() {
    const uid = currentUser.id
    try {
      const [quizzes, attempts] = await Promise.all([all('quizzes', 'id,title,course,difficulty,question_count,origin_label,created_at', 'created_at'), all('quiz_attempts', 'id,quiz_id,score,total,completed_at', 'completed_at')])
      if (currentUser?.id !== uid) return
      Object.assign(st, { quizzes, attempts, quizState: 'ready' })
    } catch (e) { if (currentUser?.id !== uid) return; st.quizState = NEEDS_TABLE.includes(e.cause?.code) ? 'setup' : 'error'; st.quizError = e.message }
    render()
  }
  async function loadPlan() {
    const uid = currentUser?.id
    try { const ent = await api('/api/entitlement'); if (currentUser?.id !== uid) return; st.ent = ent; st.entError = ''; window.Billing?.draw() } catch (e) { if (currentUser?.id !== uid) return; st.entError = e.message }
    render()
  }
  const due = () => st.cards.filter(c => new Date(c.due_at) <= new Date())
  const find = (list, id) => st[list].find(x => x.id === id)
  const usable = () => st.sources.filter(s => s.status !== 'needs_ocr')
  // What students see. Saved rows, the API and the database keep the codes.
  const COURSE = { DSA: 'Physiology', DSB: 'Anatomy' }, courseName = c => COURSE[c] || c
  const defaultCourse = () => st.course === 'all' ? 'DSA' : st.course

  // ---------- small pieces ----------
  const badge = (t, c = '') => `<span class="badge ${c}">${esc(t)}</span>`
  const empty = (t, p, b = '') => `<div class="empty"><b>${t}</b><p>${p}</p>${b}</div>`
  const errorBox = (m, act) => `<div class="err" role="alert">${esc(m)}<br><button class="outline" data-act="${act}">Try again</button></div>`
  const skeleton = '<div class="skel"></div><div class="skel"></div><div class="skel short"></div>'
  const seg = (name, options, value, label) => `<div class="seg" role="group" aria-label="${label}" data-seg="${name}">${options.map(([v, t]) => `<button type="button" data-act="seg" data-v="${v}" aria-pressed="${String(v) === String(value)}">${t}</button>`).join('')}</div>`
  const segValue = name => document.querySelector(`#sheet [data-seg="${name}"] [aria-pressed=true]`)?.dataset.v
  const field = (label, control, hint = '') => `<label class="field"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ''}</label>`
  const courseField = v => `<fieldset class="fieldset"><legend>Course</legend>${seg('course', Object.entries(COURSE), v, 'Course')}</fieldset>`
  const sourceText = s => s.status === 'needs_ocr' ? 'Scanned, needs OCR' : [s.page_count && plural(s.page_count, 'page'), s.kind === 'paste' ? 'Pasted text' : s.kind.toUpperCase(), s.status === 'partial' && 'some pages unreadable'].filter(Boolean).join(' · ')
  const prov = (b, text) => `<div class="prov ${b.basis === 'source' ? '' : 'gen'}"><p>${esc(text)}</p>${b.basis === 'source'
    ? `<details><summary>From ${esc(b.source_ref)}</summary><blockquote>“${esc(b.source_quote)}”</blockquote></details>` : badge('General knowledge', 'gen')}</div>`

  function markdown(src) {
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|\s)\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/\[Source: ([^\]]+)\]/g, '<span class="cite">$1</span>').replaceAll(GENERAL_MARK, '<span class="genk">General knowledge</span>')
    let out = '', list = ''
    const close = () => { if (list) { out += `</${list}>`; list = '' } }
    for (const line of String(src).split('\n')) {
      let m
      if ((m = /^#{1,6}\s+(.*)/.exec(line))) { close(); out += `<h3>${inline(m[1])}</h3>` }
      else if ((m = /^\s*([-*•]|\d+[.)])\s+(.*)/.exec(line))) {
        const type = /\d/.test(m[1]) ? 'ol' : 'ul'
        if (list !== type) { close(); out += `<${type}>`; list = type }
        out += `<li>${inline(m[2])}</li>`
      } else if ((m = /^>\s?(.*)/.exec(line))) { close(); out += `<blockquote>${inline(m[1])}</blockquote>` }
      else if (line.trim()) { close(); out += `<p>${inline(line)}</p>` }
      else close()
    }
    close()
    return `<div class="md">${out}</div>`
  }

  // ---------- full-screen sheet ----------
  let sheet = null, work = null, lastFocus = null
  const shell = () => document.querySelector('.shell')
  function openSheet(title, body, foot = '', opts = {}) {
    stopWork()
    if (!sheet) lastFocus = document.activeElement
    sheet = opts
    $('sheettitle').textContent = title; $('sheetbody').innerHTML = body; $('sheetfoot').innerHTML = foot
    sheetError(); $('sheet').hidden = false; document.body.classList.add('locked'); shell().inert = true
    document.querySelector('.sheetscroll').scrollTop = 0
    $('sheettitle').focus({ preventScroll: true })
  }
  function closeSheet(force) {
    if (!sheet) return
    if (!force && sheet.unsaved?.() && !confirm(sheet.warn || 'Close without saving? Your changes will be lost.')) return
    stopWork(); sheet = null
    $('sheet').hidden = true; $('sheetbody').innerHTML = ''; document.body.classList.remove('locked'); shell().inert = false
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true })
    render()
  }
  function sheetError(e) {
    $('sheeterror').innerHTML = e ? esc(e.message || e) + (e.code === 'premium_required' ? '<br><button class="outline" data-act="go-plan">See Student Plus</button>' : '') : ''
  }
  function stopWork() { work?.abort(); work = null; $('sheet').classList.remove('busy') }
  /** Runs fn with a progress panel. Returns undefined if it failed or was cancelled; the form stays filled in. */
  async function busy(text, fn) {
    if (work) return
    const mine = work = new AbortController(), uid = currentUser?.id
    sheetError(); $('busytext').textContent = text; $('sheet').classList.add('busy')
    try {
      const result = await fn(mine.signal)
      return work === mine && currentUser?.id === uid ? result : undefined
    } catch (e) { if (work === mine && e.name !== 'AbortError') sheetError(e) }
    finally { if (work === mine) stopWork() }
  }
  const AI_WAIT = 'This usually takes 5 to 40 seconds.'

  function allowAi() {
    if (!st.ent || st.ent.premium) return true // unknown plan: the server decides
    const open = window.DENTALOS_CONFIG?.billing === true
    openSheet('Student Plus', `<div class="panel"><h2>AI tools are part of Student Plus</h2><p>Generate notes, flashcards and quizzes from your lectures, and ask the AI tutor. ${open ? 'A$5 a month or A$45 a year.' : 'Payments are not set up yet, so it cannot be bought at the moment.'}</p></div><div class="note">You can still write notes, upload resources, make your own cards and review them for free.</div>`, '<button class="primary" data-act="go-plan">See Student Plus</button>')
    return false
  }

  // ---------- resources ----------
  async function upload(file, course) {
    const ext = file.name.split('.').pop().toLowerCase()
    if (!TYPES[ext]) throw new Error(ext === 'doc' ? 'Older .doc files cannot be read. Save it as .docx or PDF and try again.' : 'Use a PDF, Word (.docx), text or Markdown file.')
    if (file.size > 25 * 1024 * 1024) throw new Error('Files can be up to 25 MB.')
    if (!file.size) throw new Error('That file is empty.')
    const path = `${currentUser.id}/${crypto.randomUUID()}.${ext}`, bucket = supabaseClient.storage.from('study-materials')
    must(await bucket.upload(path, new Blob([file], { type: TYPES[ext] }), { contentType: TYPES[ext] }))
    const base = file.name.slice(0, -ext.length - 1)
    try {
      const { source } = await api('/api/sources', { course, title: base.trim().slice(0, 200) || 'Untitled', fileName: `${base.slice(0, 240)}.${ext}`, storagePath: path })
      st.sources.unshift(source)
      return source
    } catch (e) {
      // Only when the server answered: with no answer the resource may have been saved.
      if (e.code && e.code !== 'no_answer') await bucket.remove([path])
      throw e
    }
  }
  // Material is chosen as keys: "s:<id>" for a resource, "n:<id>" for a saved note.
  const keyItem = key => find(key[0] === 's' ? 'sources' : 'notes', key.slice(2))
  const split = keys => ({ sourceIds: keys.filter(k => k[0] === 's').map(k => k.slice(2)), noteIds: keys.filter(k => k[0] === 'n').map(k => k.slice(2)) })
  const pick = (key, x, sub, keys, off) => `<label class="pick"><input type="checkbox" name="src" value="${key}" ${keys.includes(key) ? 'checked' : ''} ${off ? 'disabled' : ''}><span>${esc(x.title)}<small>${courseName(x.course)} · ${sub}</small></span></label>`
  const chosenFirst = (list, prefix, keys) => [...list].sort((a, b) => keys.includes(prefix + b.id) - keys.includes(prefix + a.id))
  const picker = keys => `<fieldset class="fieldset" id="picker"><legend>Your material (up to ${MAX_ITEMS})</legend>${st.sources.length || st.notes.length ? `<div class="picklist">${st.sources.length ? `<p class="meta2">Resources</p>${chosenFirst(st.sources, 's:', keys).map(s => pick('s:' + s.id, s, sourceText(s), keys, s.status === 'needs_ocr')).join('')}` : ''}${st.notes.length ? `<p class="meta2">Saved notes</p>${chosenFirst(st.notes, 'n:', keys).map(n => pick('n:' + n.id, n, n.content.trim() ? n.origin === 'ai' ? 'AI-assisted note' : 'Your note' : 'Empty', keys, !n.content.trim())).join('')}` : ''}</div>` : '<div class="note">Nothing here yet. Upload a lecture to ground the AI in your own material.</div>'}
    <label class="outline filebtn">Upload a file<input type="file" data-upload="pick" accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,text/plain"></label></fieldset>`
  const picked = () => [...document.querySelectorAll('#picker input[name=src]:checked')].map(x => x.value)
  const pagesField = (from = '', to = '') => `<details class="pages" ${from || to ? 'open' : ''}><summary>Use only some PDF pages</summary><div>${field('From page', `<input id="pfrom" type="number" inputmode="numeric" min="1" value="${esc(from)}">`)}${field('To page', `<input id="pto" type="number" inputmode="numeric" min="1" value="${esc(to)}">`)}</div></details>`
  const pageNo = v => v === '' || v == null ? undefined : Number(v)
  const pageValues = () => ({ pageFrom: pageNo($('pfrom')?.value), pageTo: pageNo($('pto')?.value) })

  async function onUpload(input) {
    const file = input.files[0]; input.value = ''
    if (!file) return
    if (input.dataset.upload === 'pick') {
      const ids = picked(), course = segValue('course') || defaultCourse()
      const s = await busy(`Reading ${file.name}…`, () => upload(file, course))
      if (!s) return
      if (s.status !== 'needs_ocr' && ids.length < MAX_ITEMS) ids.push('s:' + s.id)
      $('picker').outerHTML = picker(ids)
      if (s.status !== 'ready') sheetError(s.status_detail)
    } else {
      openSheet('Add a resource', '')
      const s = await busy(`Reading ${file.name}…`, () => upload(file, defaultCourse()))
      if (s) openSource(s.id)
      else if (sheet) $('sheetbody').innerHTML = '<div class="note">Nothing was added. Choose another file from Resources.</div>'
    }
  }
  function openSource(id) {
    const s = find('sources', id)
    const ok = s.status !== 'needs_ocr'
    openSheet(s.title, `<p class="meta2">${esc(s.file_name || 'Pasted text')} · ${sourceText(s)} · added ${day(s.created_at)}</p>
      ${s.status_detail ? `<div class="note warn">${esc(s.status_detail)}${ok ? '' : ' On iPhone you can copy text from a photo or scan with Live Text, then add it with “Paste text”.'}</div>` : ''}
      <fieldset class="fieldset"><legend>Course</legend><div class="seg" role="group">${Object.keys(COURSE).map(c => `<button data-act="source-course" data-id="${id}" data-v="${c}" aria-pressed="${s.course === c}">${COURSE[c]}</button>`).join('')}</div></fieldset>
      ${ok ? `<div class="duo"><button class="primary" data-act="source-notes" data-id="${id}">Make notes</button><button class="primary" data-act="source-cards" data-id="${id}">Make flashcards</button><button class="outline" data-act="source-quiz" data-id="${id}">Make a quiz</button><button class="outline" data-act="source-ask" data-id="${id}">Ask the tutor</button></div><div class="panel"><h2>Text DentalOS can read</h2><div id="chunks">${skeleton}</div></div>` : ''}
      <button class="outline danger" data-act="source-delete" data-id="${id}">Delete resource</button>`)
    if (ok) loadChunks(id, 0)
  }
  async function loadChunks(id, at) {
    const mine = sheet
    try {
      const rows = must(await supabaseClient.from('study_source_chunks').select('seq,label,content').eq('source_id', id).order('seq').range(at, at + 29))
      if (sheet !== mine) return
      const html = rows.map(c => `<div class="prov"><p style="white-space:pre-wrap">${esc(c.content)}</p>${badge(c.label, 'src')}</div>`).join('') + (rows.length === 30 ? `<button class="outline" data-act="chunks-more" data-id="${id}" data-v="${at + 30}">Show more</button>` : '')
      if (at) document.querySelector('[data-act=chunks-more]').outerHTML = html; else $('chunks').innerHTML = html
    } catch (e) { if (sheet === mine) sheetError(e) }
  }
  function pasteForm() {
    openSheet('Paste text', `${courseField(defaultCourse())}${field('Title', '<input id="ptitle" maxlength="200" placeholder="e.g. Week 3 lecture: palate">')}${field('Text', '<textarea id="ptext" rows="14" maxlength="400000" placeholder="Paste lecture text here"></textarea>', 'Headings that start with # become section references.')}`,
      '<button class="primary" data-act="paste-save">Save resource</button>', { unsaved: () => $('ptext')?.value.trim() })
  }

  // ---------- notes ----------
  function openNote(id) {
    const n = find('notes', id)
    openSheet(n.title, `<div>${badge(courseName(n.course))}${n.origin === 'ai' ? badge('AI-assisted') : ''}${n.tags.map(t => badge('#' + t)).join('')}</div><p class="meta2">Updated ${day(n.updated_at)}</p>
      <div class="row" style="margin:14px 0 20px"><button class="primary" data-act="note-quickcards" data-id="${id}">Make 10 flashcards</button><button class="outline" data-act="note-cards" data-id="${id}">Card options</button><button class="outline" data-act="note-quiz" data-id="${id}">Make a quiz</button></div>
      ${n.content.trim() ? markdown(n.content) : '<div class="note">This note is empty. Tap Edit to add to it.</div>'}`,
      `<button class="outline danger" data-act="note-delete" data-id="${id}">Delete</button><button class="primary" data-act="note-edit" data-id="${id}">Edit</button>`)
  }
  function editNote(n) {
    const start = JSON.stringify([n.title, n.content, n.tags.join(', '), n.course])
    const now = () => ({ title: $('ntitle').value.trim(), content: $('ncontent').value, tags: [...new Set($('ntags').value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 20), course: segValue('course') })
    openSheet(n.id ? 'Edit note' : 'New note', `${courseField(n.course)}${field('Title', `<input id="ntitle" maxlength="200" value="${esc(n.title)}">`)}${field('Tags', `<input id="ntags" maxlength="500" autocapitalize="none" value="${esc(n.tags.join(', '))}" placeholder="e.g. saliva, week 3">`, 'Separate tags with commas.')}${field('Note', `<textarea id="ncontent" rows="18" maxlength="100000">${esc(n.content)}</textarea>`, 'Start a line with ## for a heading or - for a list. **Double stars** make text bold.')}`,
      '<button class="primary" data-act="note-save">Save note</button>',
      { note: n, now, unsaved: () => { const v = now(); return n.draft || JSON.stringify([v.title, v.content, v.tags.join(', '), v.course]) !== start } })
  }
  async function saveNote(values, n) {
    if (!values.title) return sheetError('Give the note a title first.')
    const saved = await busy('Saving…', async () => must(await (n.id
      ? supabaseClient.from('study_notes').update(values).eq('id', n.id) : supabaseClient.from('study_notes').insert({ ...values, origin: n.origin || 'manual' })).select().single()))
    if (!saved) return
    st.notes = [saved, ...st.notes.filter(x => x.id !== saved.id)]
    notify('Note saved'); render(); openNote(saved.id)
  }
  function generateNotesForm(keys = []) {
    if (!allowAi()) return
    openSheet('Generate notes', `${courseField((keys[0] && keyItem(keys[0])?.course) || defaultCourse())}
      ${field('Topic', '<input id="gtopic" maxlength="300" placeholder="e.g. Innervation of the tongue">')}
      ${field('Learning objectives', '<textarea id="gobj" rows="4" maxlength="4000" placeholder="One per line (optional)"></textarea>')}
      ${picker(keys)}${pagesField()}
      ${field('Or paste text', '<textarea id="gtext" rows="4" maxlength="40000" placeholder="Paste part of a lecture (optional)"></textarea>', 'Up to 40,000 characters. For more, save it as a resource.')}
      <div class="note">With material or pasted text, each point is matched to your material. With only a topic, everything is labelled general knowledge.</div>`,
      '<button class="primary" data-act="notes-run">Generate notes</button>')
  }
  async function runNotes() {
    const body = { course: segValue('course'), topic: $('gtopic').value, objectives: $('gobj').value, text: $('gtext').value, ...split(picked()), ...pageValues() }
    if (!body.topic.trim() && !body.objectives.trim() && !body.text.trim() && !picked().length) return sheetError('Add a topic, objectives, text or some material first.')
    const r = await busy(`Writing your notes. ${AI_WAIT}`, s => api('/api/ai/notes', body, s))
    if (!r) return
    const draft = { title: r.title, course: r.course, content: r.content, tags: [], origin: 'ai', draft: true }
    openSheet(r.title, `<div class="note">${r.stats.source ? `<b>${plural(r.stats.source, 'point')}</b> matched to your material, <b>${r.stats.general}</b> from general knowledge. The sources are checked, but the AI’s wording can add detail, so compare important facts with your lecture.` : 'Everything here is general knowledge, not from your lectures.'}${r.stats.rejected ? ` ${plural(r.stats.rejected, 'claimed quote')} could not be found in your material, so ${r.stats.rejected === 1 ? 'it was' : 'they were'} labelled general knowledge.` : ''}</div>${r.coverage ? `<div class="note warn">${esc(r.coverage)}</div>` : ''}${markdown(r.content)}`,
      '<button class="outline" data-act="draft-edit">Edit first</button><button class="primary" data-act="draft-save">Save note</button>', { draft, unsaved: () => true, warn: 'Discard these notes? They have not been saved.' })
  }

  // ---------- flashcards ----------
  function cardsForm(keys = []) {
    if (!allowAi()) return
    openSheet('Make flashcards', `${picker(keys)}${pagesField()}
      <fieldset class="fieldset"><legend>Number of cards</legend>${seg('count', [[10, 10], [20, 20], [30, 30]], 10, 'Number of cards')}</fieldset>
      <fieldset class="fieldset"><legend>Difficulty</legend>${seg('difficulty', [['mixed', 'Mixed'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'mixed', 'Difficulty')}</fieldset>
      <fieldset class="fieldset"><legend>Card styles</legend>${[['recall', 'Recall', 'A direct question'], ['cloze', 'Fill the gap', 'A sentence with a missing term'], ['clinical', 'Clinical', 'A short scenario']].map(([v, t, d]) => `<label class="pick"><input type="checkbox" name="style" value="${v}" checked><span>${t}<small>${d}</small></span></label>`).join('')}</fieldset>
      <label class="pick"><input type="checkbox" id="cgeneral"><span>Allow some general knowledge<small>Labelled on each card. Off means every card must be backed by your material.</small></span></label>`,
      '<button class="primary" data-act="cards-run">Generate cards</button>')
  }
  async function runCards() {
    const keys = picked()
    const styles = [...document.querySelectorAll('#sheet [name=style]:checked')].map(x => x.value)
    if (!keys.length) return sheetError('Choose a note or a resource first.')
    if (!styles.length) return sheetError('Choose at least one card style.')
    await makeCards({ ...split(keys), count: Number(segValue('count')), difficulty: segValue('difficulty'), styles, includeGeneral: $('cgeneral').checked, ...pageValues() })
  }
  async function makeCards(body) {
    const r = await busy(`Writing your cards. ${AI_WAIT}`, s => api('/api/ai/flashcards', body, s))
    if (!r) return
    const origin = find('notes', body.noteIds[0]) || find('sources', body.sourceIds[0])
    openSheet('Check your cards', `<div class="note"><b>${plural(r.cards.length, 'card')}</b> ready${r.cards.length < r.requested ? `. You asked for ${r.requested}; this material did not support more` : ''}.${r.dropped ? ` ${plural(r.dropped, 'card')} left out because ${r.dropped === 1 ? 'it was' : 'they were'} not backed by your material.` : ''}</div>${r.coverage ? `<div class="note warn">${esc(r.coverage)}</div>` : ''}
      ${courseField(origin?.course || 'DSA')}${field('Deck name', `<input id="dtitle" maxlength="200" value="${esc(origin?.title || 'New deck')}">`)}<div id="preview">${r.cards.map((c, i) => `<div class="cardedit" data-i="${i}">${cardBadges(c)}<label>Front<textarea rows="3" maxlength="2000" data-f="front">${esc(c.front)}</textarea></label><label>Back<textarea rows="3" maxlength="4000" data-f="back">${esc(c.back)}</textarea></label>${c.source_quote ? `<p class="quote">“${esc(c.source_quote)}”</p>` : ''}<button class="outline danger" data-act="preview-remove">Remove</button></div>`).join('')}</div>`,
      '<button class="primary" data-act="deck-save">Save deck</button>', { cards: r.cards, origin: r.origin, unsaved: () => true, warn: 'Discard these cards? They have not been saved.' })
  }
  const cardBadges = c => badge(STYLE[c.style]) + badge(LEVEL[c.difficulty]) + (c.basis === 'source' ? badge(c.source_ref || 'Your material', 'src') : c.basis === 'general' ? badge('General knowledge', 'gen') : badge('Your wording'))
  // An edited card may no longer say what its source says, so it stops claiming that it does.
  const edited = (c, front, back) => front === c.front && back === c.back ? {} : { front, back, basis: c.basis === 'source' ? 'own' : c.basis }
  async function saveDeck() {
    const title = $('dtitle').value.trim(), course = segValue('course'), boxes = [...document.querySelectorAll('#preview .cardedit')]
    if (!title) return sheetError('Give the deck a name first.')
    if (!boxes.length) return sheetError('There are no cards left to save.')
    const cards = boxes.map(b => { const c = sheet.cards[b.dataset.i], v = f => b.querySelector(`[data-f=${f}]`).value.trim(); return { ...c, ...edited(c, v('front'), v('back')) } })
    if (cards.some(c => !c.front || !c.back)) return sheetError('Every card needs a front and a back.')
    const origin_label = sheet.origin
    const id = await busy('Saving…', async () => {
      const id = must(await supabaseClient.rpc('save_flashcard_deck', { p_deck: { course, title, origin_label }, p_cards: cards }))
      await loadAll()
      return id
    })
    if (!id) return
    notify('Deck saved'); openDeck(id)
  }
  const deckCards = async id => must(await supabaseClient.from('flashcards').select('*').eq('deck_id', id).order('position').order('created_at').limit(1000))
  async function openDeck(id) {
    const d = find('decks', id)
    if (!d) return closeSheet(true)
    openSheet(d.title, skeleton)
    const mine = sheet
    let cards
    try { cards = await deckCards(id) } catch (e) { if (sheet === mine) { $('sheetbody').innerHTML = ''; sheetError(e) } return }
    if (sheet !== mine) return
    sheet.cards = cards; sheet.deck = d
    const n = cards.filter(c => new Date(c.due_at) <= new Date()).length
    $('sheetbody').innerHTML = `<div>${badge(courseName(d.course))}${d.origin_label ? badge('From ' + d.origin_label) : ''}</div><p class="meta2">${plural(cards.length, 'card')} · ${n} due</p>
      <div class="row" style="margin:14px 0"><button class="outline" data-act="card-new" data-id="${id}">Add a card</button><button class="outline" data-act="deck-rename" data-id="${id}">Rename</button><button class="outline danger" data-act="deck-delete" data-id="${id}">Delete deck</button></div>
      ${cards.map(c => `<div class="item"><b>${esc(c.front)}</b><p>${esc(c.back)}</p><div style="margin-top:10px">${cardBadges(c)}</div><p class="meta2">${c.reps || c.lapses ? `Next review ${new Date(c.due_at) <= new Date() ? 'now' : day(c.due_at)}` : 'New'}</p><div class="row"><button class="outline" data-act="card-edit" data-id="${c.id}">Edit</button><button class="outline danger" data-act="card-delete" data-id="${c.id}">Delete</button></div></div>`).join('') || empty('No cards left', 'Add one, or delete the deck.')}`
    $('sheetfoot').innerHTML = cards.length ? `<button class="outline" data-act="practise" data-id="${id}">Practise all</button>${n ? `<button class="primary" data-act="review" data-id="${id}">Review ${n} due</button>` : ''}` : ''
  }
  function editCard(deckId, c) {
    const val = () => [$('cfront').value.trim(), $('cback').value.trim()]
    openSheet(c ? 'Edit card' : 'New card', `${field('Front', `<textarea id="cfront" rows="4" maxlength="2000">${esc(c?.front)}</textarea>`)}${field('Back', `<textarea id="cback" rows="5" maxlength="4000">${esc(c?.back)}</textarea>`)}${c?.basis === 'source' ? '<div class="note">Changing this card removes its “from your material” label, because the wording becomes yours.</div>' : ''}`,
      `<button class="outline" data-act="deck-open" data-id="${deckId}">Back</button><button class="primary" data-act="card-save">Save card</button>`, { deckId, card: c, val, unsaved: () => { const [f, b] = val(); return f !== (c?.front || '') || b !== (c?.back || '') } })
  }
  async function saveCard() {
    const { deckId, card: c, val } = sheet, [front, back] = val(), position = st.cards.filter(x => x.deck_id === deckId).length + 1
    if (!front || !back) return sheetError('Fill in both sides of the card.')
    const ok = await busy('Saving…', async () => {
      const change = c ? edited(c, front, back) : null
      if (!c) must(await supabaseClient.from('flashcards').insert({ deck_id: deckId, front, back, position }).select().single())
      else if (Object.keys(change).length) must(await supabaseClient.from('flashcards').update(change).eq('id', c.id).select().single())
      await loadAll(); return true
    })
    if (ok) { notify('Card saved'); openDeck(deckId) }
  }
  async function startReview(deckId, practise) {
    openSheet(practise ? 'Practise' : 'Review', skeleton)
    const mine = sheet
    try {
      let q = supabaseClient.from('flashcards').select('*')
      if (deckId) q = q.eq('deck_id', deckId)
      if (!practise) q = q.lte('due_at', new Date().toISOString())
      const queue = must(await q.order('due_at').limit(practise ? 500 : 100))
      if (sheet !== mine) return
      Object.assign(sheet, { queue, done: 0, again: 0, deckId, practise, shown: false })
      showCard()
    } catch (e) { if (sheet === mine) { $('sheetbody').innerHTML = ''; sheetError(e) } }
  }
  function showCard() {
    const r = sheet, c = r.queue[0]
    if (!c) {
      $('sheetbody').innerHTML = empty(r.done ? 'Session finished' : 'Nothing is due', r.done ? `You went through ${plural(r.done, 'card')}${r.practise ? '. Practice does not change your review dates.' : r.again ? `, with ${r.again} marked Again.` : '.'}` : 'Come back when cards are due, or practise a deck.')
      $('sheetfoot').innerHTML = '<button class="primary" data-act="sheet-close">Done</button>'; return
    }
    $('sheettitle').textContent = `${r.practise ? 'Practise' : 'Review'}: ${r.queue.length} left`
    $('sheetbody').innerHTML = `<div class="flash" aria-live="polite"><div>${esc(c.front)}</div>${r.shown ? `<hr><div>${esc(c.back)}</div>` : ''}</div><div style="margin-top:12px">${r.shown ? cardBadges(c) : badge(STYLE[c.style])}</div>${r.shown && c.basis === 'source' && c.source_quote ? `<p class="quote">“${esc(c.source_quote)}”</p>` : ''}`
    $('sheetfoot').innerHTML = !r.shown ? '<button class="primary" data-act="show-answer">Show answer</button>' : r.practise ? '<button class="primary" data-act="practise-next">Next card</button>'
      : `<div class="rate">${[['again', 'Again'], ['hard', 'Hard'], ['good', 'Good'], ['easy', 'Easy']].map(([v, t]) => `<button class="${v === 'good' ? 'primary' : 'outline'}" data-act="rate" data-v="${v}">${t}</button>`).join('')}</div>`
  }
  async function rate(rating) {
    const r = sheet, c = r.queue[0]
    if (r.saving) return
    r.saving = true; sheetError()
    try {
      const next = must(await supabaseClient.rpc('review_flashcard', { p_card: c.id, p_rating: rating }))
      const mine = find('cards', c.id); if (mine) mine.due_at = next.due_at
      st.reviews.unshift({ rating, reviewed_at: new Date().toISOString() })
      if (sheet !== r) return
      r.queue.shift(); r.done++; r.shown = false
      if (rating === 'again') { r.again++; r.queue.push(c) }
      showCard()
    } catch (e) { if (sheet === r) sheetError(e) } finally { r.saving = false }
  }

  // ---------- AI tutor ----------
  function renderAsk() {
    const box = $('askform'), text = $('question')?.value ?? '', c = st.ctx
    c.ids = c.ids.filter(keyItem)
    if (!c.ids.length) c.sourcesOnly = false
    const hints = { ask: 'e.g. Compare the hard and soft palate', plan: 'What are you studying for?' }
    const select = (id, label, opts, v) => `<select id="${id}" class="chip" aria-label="${label}">${opts.map(([x, t]) => `<option value="${x}" ${x === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`
    box.innerHTML = `<div class="seg" role="group" aria-label="Mode">${[['ask', 'Ask'], ['plan', 'Study plan']].map(([v, t]) => `<button type="button" data-act="mode" data-v="${v}" aria-pressed="${st.mode === v}">${t}</button>`).join('')}</div>
      <textarea id="question" rows="3" maxlength="4000" aria-label="Your question or topic" placeholder="${hints[st.mode]}">${esc(text)}</textarea>
      <div class="row"><button type="button" class="chip" data-act="context">${c.ids.length ? plural(c.ids.length, 'item') + (c.sourcesOnly ? ' only' : ' attached') : 'Attach material'}</button>${st.thread.length && !st.asking ? '<button type="button" class="chip" data-act="thread-clear">New conversation</button>' : ''}${st.mode === 'plan' ? select('plandays', 'Days', [[3, '3 days'], [7, '7 days'], [14, '14 days'], [28, '28 days']], st.days) + select('planmins', 'Time a day', [[30, '30 min a day'], [60, '1 hour a day'], [120, '2 hours a day'], [180, '3 hours a day']], st.minutes) : ''}</div>
      <div class="row"><button class="primary" type="submit" ${st.asking ? 'disabled' : ''}>${st.mode === 'ask' ? 'Ask' : 'Create plan'}</button></div>${st.ent?.premium ? `<p class="meta2">${st.ent.usage.dayLimit - st.ent.usage.usedDay} of ${st.ent.usage.dayLimit} AI requests left today</p>` : st.ent ? '<p class="meta2">The AI tutor is part of Student Plus.</p>' : ''}`
  }
  function renderThread() {
    $('thread').innerHTML = st.thread.map((t, i) => `<div class="bubble">${esc(t.label)}</div><div class="answer">${answerHtml(t, i)}</div>`).join('') || (st.asking ? '' : '<div class="note">Ask a question, then follow up, or plan your study. Attach material first if you want answers from your own lectures and notes.</div>')
  }
  function answerHtml(t, i) {
    if (t.error) return `<div class="err" role="alert">${esc(t.error)}<br><button class="outline" data-act="${t.code === 'premium_required' ? 'go-plan' : 'retry'}" data-i="${i}">${t.code === 'premium_required' ? 'See Student Plus' : 'Try again'}</button></div>`
    if (!t.r) return `<p class="meta2" role="status">Working on it. ${AI_WAIT}</p>${skeleton}<button class="outline" data-act="ask-cancel">Cancel</button>`
    const r = t.r, info = `${r.usedSources.length ? `<p class="meta2">Material given to the AI: ${esc(r.usedSources.join(', '))}</p>` : ''}${r.coverage ? `<div class="note warn">${esc(r.coverage)}</div>` : ''}`
    const save = `<button class="outline" data-act="answer-save" data-i="${i}" ${t.saved ? 'disabled' : ''}>${t.saved ? 'Saved to notes' : 'Save to notes'}</button>`
    if (r.mode === 'plan') return `${info}<div class="panel"><h2>Your plan</h2><p>${esc(r.plan.summary)}</p></div>${r.plan.days.map((d, n) => `<div class="item"><b>Day ${n + 1}: ${esc(d.focus)}</b>${d.tasks.map(k => `<p><b style="display:inline;font-size:14px">${k.minutes} min</b> ${esc(k.text)}</p>`).join('')}</div>`).join('')}${r.plan.tips.length ? `<div class="note">${r.plan.tips.map(esc).join('<br>')}</div>` : ''}${save}`
    if (r.notFound) return `${info}<div class="note warn">Your material does not seem to answer this. Try other material or pages, or allow general knowledge.</div>`
    return `${info}${r.blocks.map(b => prov(b, b.text)).join('')}<div class="row">${save}</div>${r.followUps.length ? `<div class="chips" style="margin-top:12px">${r.followUps.map(f => `<button data-act="followup" data-v="${esc(f)}">${esc(f)}</button>`).join('')}</div>` : ''}`
  }
  async function ask(body, label) {
    if (st.asking || !allowAi()) return
    const mine = st, entry = { label, body }, ctl = st.asking = new AbortController()
    if (body.mode === 'ask') body = { ...body, history: st.thread.filter(t => t.r?.mode === 'ask').slice(-3).flatMap(t => [{ role: 'student', text: t.label }, { role: 'assistant', text: t.r.blocks.map(b => b.text).join(' ') }]) }
    st.thread.push(entry); renderThread(); renderAsk()
    document.querySelector('#thread .bubble:last-of-type')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    try { entry.r = await api('/api/ai/assistant', body, ctl.signal) } catch (e) { entry.error = e.name === 'AbortError' ? 'Cancelled.' : e.message; entry.code = e.code }
    if (st !== mine) return
    st.asking = null; renderThread(); renderAsk()
  }
  function submitAsk() {
    const q = $('question').value.trim(), c = st.ctx
    if (st.mode === 'ask' && !q) return notify('Type a question first')
    if (st.mode !== 'ask' && !q && !c.ids.length) return notify('Add a topic or a resource first')
    if (st.asking || !allowAi()) return
    const body = { mode: st.mode, question: q, ...split(c.ids), sourcesOnly: c.sourcesOnly, pageFrom: pageNo(c.from), pageTo: pageNo(c.to), ...(st.mode === 'plan' && { days: st.days, minutes: st.minutes }) }
    $('question').value = ''
    ask(body, st.mode === 'ask' ? q : `Study plan: ${q || 'my material'}`)
  }
  function contextForm() {
    const c = st.ctx
    openSheet('Material for the tutor', `${picker(c.ids)}${pagesField(c.from, c.to)}<label class="pick"><input type="checkbox" id="only" ${c.sourcesOnly ? 'checked' : ''}><span>Use only this material<small>No general knowledge in answers.</small></span></label>`, '<button class="primary" data-act="context-save">Use these</button>')
  }
  async function saveAnswer(i, el) {
    const t = st.thread[i], r = t.r; el.disabled = true
    const clean = s => s.replace(/\s*\n\s*/g, ' ')
    const content = r.mode === 'plan' ? [r.plan.summary, '', ...r.plan.days.flatMap((d, n) => [`## Day ${n + 1}: ${d.focus}`, '', ...d.tasks.map(k => `- ${k.minutes} min: ${clean(k.text)}`), '']), ...(r.plan.tips.length ? ['## Tips', '', ...r.plan.tips.map(x => `- ${x}`)] : [])].join('\n')
      : [...(r.usedSources.length ? [] : [GENERAL_BANNER, '']), ...r.blocks.map(b => `- ${clean(b.text)}${b.basis === 'source' ? ` [Source: ${b.source_ref.replace(/[[\]]/g, '')}]` : r.usedSources.length ? ' ' + GENERAL_MARK : ''}`)].join('\n')
    try {
      const n = must(await supabaseClient.from('study_notes').insert({ course: (find('sources', t.body.sourceIds[0]) || find('notes', t.body.noteIds[0]))?.course || defaultCourse(), title: t.label.slice(0, 200), content, origin: 'ai' }).select().single())
      st.notes.unshift(n); t.saved = true; notify('Saved to your notes'); renderThread()
    } catch (e) { notify(e.message); el.disabled = false }
  }

  // ---------- quizzes ----------
  const TYPE = { mcq: 'Multiple choice', short: 'Short answer' }
  const MARK = [[0, 'Missed it'], [0.5, 'Partly'], [1, 'Got it']]
  const score = a => `${Number(a.score)} of ${a.total}`
  const percent = a => Math.round(a.score / a.total * 100)
  function quizForm(keys = []) {
    if (!allowAi()) return
    openSheet('Make a quiz', `${field('Topic', '<input id="qtopic" maxlength="300" placeholder="e.g. Muscles of mastication">', 'Optional if you choose material below.')}${picker(keys)}${pagesField()}
      <fieldset class="fieldset"><legend>Number of questions</legend>${seg('count', [[5, 5], [10, 10], [15, 15], [20, 20]], 10, 'Number of questions')}</fieldset>
      <fieldset class="fieldset"><legend>Question type</legend>${seg('types', [['both', 'Both'], ['mcq', 'Multiple choice'], ['short', 'Short answer']], 'both', 'Question type')}</fieldset>
      <fieldset class="fieldset"><legend>Difficulty</legend>${seg('difficulty', [['mixed', 'Mixed'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'mixed', 'Difficulty')}</fieldset>
      <label class="pick"><input type="checkbox" id="qgeneral"><span>Allow some general knowledge<small>Labelled on each question. With only a topic, every question is general knowledge.</small></span></label>`,
      '<button class="primary" data-act="quiz-run">Generate quiz</button>')
  }
  async function runQuiz() {
    const keys = picked(), topic = $('qtopic').value.trim(), types = segValue('types')
    if (!topic && !keys.length) return sheetError('Add a topic or choose some material first.')
    const r = await busy(`Writing your quiz. ${AI_WAIT}`, s => api('/api/ai/quiz', { topic, ...split(keys), ...pageValues(), count: Number(segValue('count')), difficulty: segValue('difficulty'), types: types === 'both' ? ['mcq', 'short'] : [types], sourcesOnly: keys.length > 0 && !$('qgeneral').checked }, s))
    if (!r) return
    const own = r.questions.filter(q => q.basis === 'source').length, n = r.questions.length
    openSheet('Your quiz is ready', `<div class="note"><b>${plural(n, 'question')}</b> ready: ${own} from your material, ${n - own} from general knowledge.${n < r.requested ? ` You asked for ${r.requested}; the rest could not be supported.` : ''}${r.dropped ? ` ${plural(r.dropped, 'question')} left out after checking.` : ''}</div>${r.coverage ? `<div class="note warn">${esc(r.coverage)}</div>` : ''}${courseField((keys[0] && keyItem(keys[0])?.course) || defaultCourse())}${field('Quiz name', `<input id="qtitle" maxlength="200" value="${esc(r.title)}">`)}`,
      '<button class="primary" data-act="quiz-save">Save and start</button>', { result: r, unsaved: () => true, warn: 'Discard this quiz? It has not been saved.' })
  }
  async function saveQuiz() {
    const r = sheet.result, title = $('qtitle').value.trim(), course = segValue('course')
    if (!title) return sheetError('Give the quiz a name first.')
    const q = await busy('Saving…', async () => must(await supabaseClient.from('quizzes').insert({ title, course, difficulty: r.difficulty, questions: r.questions, origin_label: r.origin || null }).select().single()))
    if (!q) return
    st.quizzes.unshift(q); startQuiz(q)
  }
  const loadQuiz = async id => must(await supabaseClient.from('quizzes').select('*').eq('id', id).single())
  async function openQuiz(id) {
    const q = find('quizzes', id), past = st.attempts.filter(a => a.quiz_id === id)
    openSheet(q.title, `<div>${badge(courseName(q.course))}${badge(plural(q.question_count, 'question'))}${badge(LEVEL[q.difficulty] || 'Mixed')}</div>${q.origin_label ? `<p class="meta2">Made from ${esc(q.origin_label)}</p>` : ''}
      <div class="sectionhead" style="margin-top:22px"><h2>Your attempts</h2></div>${past.map(a => `<button class="item" data-act="attempt-open" data-id="${a.id}"><b>${score(a)} (${percent(a)}%)</b><p>${day(a.completed_at)}</p></button>`).join('') || '<div class="note">You have not finished this quiz yet.</div>'}
      <button class="outline danger" data-act="quiz-delete" data-id="${id}">Delete quiz</button>`, `<button class="primary" data-act="quiz-start" data-id="${id}">${past.length ? 'Try again' : 'Start quiz'}</button>`)
  }
  function startQuiz(quiz) {
    openSheet(quiz.title, '', '', { quiz, at: 0, answers: [], shown: false, unsaved: () => sheet.answers.length > 0 && !sheet.saved, warn: 'Leave this quiz? Your answers so far will not be saved.' })
    showQuestion()
  }
  const options = (q, choice) => q.options.map((o, k) => `<button class="opt ${choice === undefined ? '' : k === q.answer_index ? 'right' : k === choice ? 'wrong' : ''}" data-act="quiz-pick" data-v="${k}" ${choice === undefined ? '' : 'disabled'}>${esc(o)}${choice !== undefined && k === q.answer_index ? ' (correct)' : k === choice ? ' (your answer)' : ''}</button>`).join('')
  const modelAnswer = q => `<div class="panel"><h2>Model answer</h2><p>${esc(q.answer)}</p>${q.key_points.length ? `<p><b>A good answer mentions</b></p><ul>${q.key_points.map(k => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}</div>`
  function showQuestion() {
    const s = sheet, qs = s.quiz.questions, q = qs[s.at], a = s.answers[s.at], last = s.at === qs.length - 1
    $('sheettitle').textContent = `Question ${s.at + 1} of ${qs.length}`
    $('sheetbody').innerHTML = `<div class="meter"><i style="transform:scaleX(${(s.at + (s.shown ? 1 : 0)) / qs.length})"></i></div><div>${badge(TYPE[q.type])}${badge(LEVEL[q.difficulty])}</div><h3 class="question">${esc(q.question)}</h3>
      ${q.type === 'mcq' ? options(q, a?.choice) : s.shown ? `<div class="note"><b>Your answer</b><br>${esc(a.text) || 'Left blank'}</div>${modelAnswer(q)}` : field('Your answer', '<textarea id="qanswer" rows="5" maxlength="4000"></textarea>')}
      ${s.shown ? prov(q, q.explanation) : ''}${s.shown && q.type === 'short' ? `<fieldset class="fieldset"><legend>Mark yourself against the model answer</legend><div class="seg" role="group" aria-label="Your mark">${MARK.map(([v, t]) => `<button data-act="quiz-mark" data-v="${v}" aria-pressed="${a.mark === v}">${t}</button>`).join('')}</div></fieldset>` : ''}`
    $('sheetfoot').innerHTML = s.shown ? `<button class="primary" data-act="quiz-next" ${q.type === 'short' && a.mark === undefined ? 'disabled' : ''}>${last ? 'Finish' : 'Next question'}</button>` : q.type === 'short' ? '<button class="primary" data-act="quiz-show">Show model answer</button>' : ''
  }
  async function nextQuestion() {
    const s = sheet
    sheetError()
    if (s.at < s.quiz.questions.length - 1) { s.at++; s.shown = false; showQuestion(); document.querySelector('.sheetscroll').scrollTop = 0; return }
    const answers = s.answers.map(a => 'choice' in a ? { choice: a.choice } : { text: a.text, mark: a.mark })
    const r = await busy('Saving your result…', async () => must(await supabaseClient.rpc('submit_quiz_attempt', { p_quiz: s.quiz.id, p_answers: answers })))
    if (!r) return // the error is shown and Finish tries again
    s.saved = true
    const attempt = { id: r.id, quiz_id: s.quiz.id, score: r.score, total: r.total, completed_at: new Date().toISOString() }
    st.attempts.unshift(attempt); showResult(s.quiz, attempt, answers)
  }
  function showResult(quiz, attempt, answers) {
    openSheet('Result', `<div class="panel"><p class="price">${score(attempt)} <small>${percent(attempt)}%</small></p><p>${quiz.questions.some(q => q.type === 'short') ? 'Short answers use the marks you gave yourself.' : esc(quiz.title)}</p></div>${quiz.questions.map((q, i) => { const a = answers[i] || {}; return `<div class="panel"><h2>${i + 1}. ${esc(q.question)}</h2>${q.type === 'mcq' ? options(q, a.choice ?? -1) : `<p>${badge(MARK.find(m => m[0] === Number(a.mark))?.[1] || 'Not marked')}</p><p><b>Your answer:</b> ${esc(a.text) || 'Left blank'}</p><p><b>Model answer:</b> ${esc(q.answer)}</p>`}${prov(q, q.explanation)}</div>` }).join('')}`,
      `<button class="outline" data-act="quiz-start" data-id="${quiz.id}">Try again</button><button class="primary" data-act="sheet-close">Done</button>`)
  }
  async function openAttempt(id) {
    const attempt = find('attempts', id)
    const got = await busy('Loading…', () => Promise.all([loadQuiz(attempt.quiz_id), supabaseClient.from('quiz_attempts').select('answers').eq('id', id).single().then(must)]))
    if (got) showResult(got[0], attempt, got[1].answers)
  }
  function renderQuizzes() {
    const box = $('quizbody')
    if (st.quizState === 'loading') { box.innerHTML = skeleton; return }
    if (st.quizState === 'setup') { box.innerHTML = empty('Quizzes are not switched on yet', 'This site needs a DentalOS database update before quizzes can be made and saved. Your notes and flashcards are not affected.'); return }
    if (st.quizState === 'error') { box.innerHTML = errorBox(st.quizError, 'quiz-reload'); return }
    box.innerHTML = `<div class="duo one"><button class="primary" data-act="quiz-form">Make a quiz with AI</button></div>${st.quizzes.map(q => { const past = st.attempts.filter(a => a.quiz_id === q.id); return `<button class="item" data-act="quiz-open" data-id="${q.id}"><b>${esc(q.title)}</b><div style="margin-top:9px">${badge(courseName(q.course))}${badge(plural(q.question_count, 'question'))}${past.length ? badge(`Best ${Math.max(...past.map(percent))}%`, 'src') : badge('Not taken')}</div></button>` }).join('') || empty('No quizzes yet', 'Make one from a lecture, a note or a topic.')}`
  }

  // ---------- AI allowance, under the plan ----------
  function renderPlan() {
    const e = st.ent
    if (!e) { $('aiusage').innerHTML = st.entError ? errorBox(st.entError, 'plan-refresh') : skeleton; return }
    const meter = (l, n, max) => `<div class="meta2">${l}: ${n} of ${max}</div><div class="meter"><i style="transform:scaleX(${Math.min(1, n / max)})"></i></div>`
    $('aiusage').innerHTML = `${st.entError ? errorBox(st.entError, 'plan-refresh') : ''}${e.premium ? `<div class="panel"><h2>AI requests</h2>${meter('Last 24 hours', e.usage.usedDay, e.usage.dayLimit)}${meter('Last 30 days', e.usage.usedMonth, e.usage.monthLimit)}</div>` : '<div class="panel"><h2>Student Plus features are locked</h2><p>3D teeth, the Anatomy Lab, the AI tutor and the notes, flashcard and quiz generators unlock with an active Student Plus plan. Everything you have saved stays available.</p></div>'}${e.aiConfigured ? '' : '<div class="note warn">The AI service is not set up on this site, so AI requests will fail until it is.</div>'}`
  }

  // ---------- pages ----------
  function renderLibrary() {
    $('libsearch').placeholder = st.tab === 'notes' ? 'Search notes, tags and text' : 'Search resources'
    document.querySelectorAll('[data-act=lib-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === st.tab))
    document.querySelectorAll('[data-act=lib-course]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === st.course))
    $('anatomylink').hidden = st.course === 'DSA'
    const q = st.q.trim().toLowerCase(), hit = (x, ...f) => (st.course === 'all' || x.course === st.course) && f.join(' ').toLowerCase().includes(q)
    let html
    if (st.error) html = errorBox(st.error, 'reload')
    else if (!st.loaded) html = skeleton
    else if (st.tab === 'notes') {
      const list = st.notes.filter(n => hit(n, n.title, n.tags.join(' '), n.content))
      html = list.map(n => `<button class="item" data-act="note-open" data-id="${n.id}"><b>${esc(n.title)}</b><p>${esc(n.content.replace(/\[(Source:[^\]]*|General knowledge)\]|[#*>]|^- /gm, '').replace(/\s+/g, ' ').trim().slice(0, 110))}</p><div style="margin-top:9px">${badge(courseName(n.course))}${n.origin === 'ai' ? badge('AI-assisted') : ''}${n.tags.slice(0, 4).map(t => badge('#' + t)).join('')}</div></button>`).join('')
        || (st.notes.length ? empty('No matching notes', 'Try another word or course.') : empty('Your notes start here', 'Write one yourself, or generate structured notes from a lecture or topic.'))
    } else {
      const list = st.sources.filter(s => hit(s, s.title, s.file_name))
      html = `<div class="duo"><label class="primary filebtn">Upload a file<input type="file" data-upload="page" accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,text/plain"></label><button class="outline" data-act="paste">Paste text</button></div><p class="meta2" style="margin-bottom:12px">PDF, Word (.docx), text or Markdown, up to 25 MB. Files stay private to you.</p>` + (list.map(s => `<button class="item" data-act="source-open" data-id="${s.id}"><b>${esc(s.title)}</b><div style="margin-top:9px">${badge(courseName(s.course))}${badge(sourceText(s), s.status === 'needs_ocr' ? 'bad' : s.status === 'partial' ? 'gen' : '')}</div></button>`).join('')
        || (st.sources.length ? empty('No matching resources', 'Try another word or course.') : empty('No resources yet', 'Add lecture slides or readings to make notes and cards from them.')))
    }
    if ($('library').innerHTML !== html) $('library').innerHTML = html
  }
  function renderCards() {
    if (st.error) { $('cardsbody').innerHTML = errorBox(st.error, 'reload'); return }
    if (!st.loaded) { $('cardsbody').innerHTML = skeleton; return }
    const d = due(), total = {}, dueIn = {}
    st.cards.forEach(c => { total[c.deck_id] = (total[c.deck_id] || 0) + 1 }); d.forEach(c => { dueIn[c.deck_id] = (dueIn[c.deck_id] || 0) + 1 })
    $('cardsbody').innerHTML = `${d.length ? `<div class="panel due"><h2>${plural(d.length, 'card')} due</h2><p>Short, regular reviews make facts stick.</p><button class="light" data-act="review">Start review</button></div>` : st.cards.length ? '<div class="note">Nothing is due right now.</div>' : ''}
      <div class="duo"><button class="primary" data-act="cards-form">Make cards with AI</button><button class="outline" data-act="deck-new">New empty deck</button></div>
      ${st.decks.map(k => `<button class="item" data-act="deck-open" data-id="${k.id}"><b>${esc(k.title)}</b><div style="margin-top:9px">${badge(courseName(k.course))}${badge(plural(total[k.id] || 0, 'card'))}${dueIn[k.id] ? badge(`${dueIn[k.id]} due`, 'src') : ''}</div></button>`).join('') || empty('No decks yet', 'Make one from a note or a lecture.')}`
  }
  function renderHome() {
    const d = due().length
    $('homestudy').innerHTML = `
      <div class="sectionhead"><div><h2>Study</h2><p>${!st.loaded ? 'Your notes and cards' : d ? `${plural(d, 'card')} due for review` : `${plural(st.notes.length, 'note')} and ${plural(st.decks.length, 'deck')}`}</p></div></div>
      <div class="duo">${d ? '<button class="primary" data-act="review">Review due cards</button>' : '<button class="primary" data-act="note-generate">Generate notes</button>'}<button class="outline" data-act="go-assistant">Ask the AI tutor</button><button class="outline" data-act="go-learning">My notes</button><button class="outline" data-act="go-quizzes">Quizzes</button></div>`
  }
  function renderProgress() {
    if (st.error) { $('progressbody').innerHTML = errorBox(st.error, 'reload'); return }
    if (!st.loaded) { $('progressbody').innerHTML = skeleton; return }
    const r = st.reviews, ok = r.filter(x => x.rating !== 'again').length, tile = (n, t) => `<article><strong>${n}</strong><b>${t}</b></article>`
    const count = (list, c) => list.filter(x => x.course === c).length
    $('progressbody').innerHTML = `<div class="sectionhead"><h2>Flashcards, last 7 days</h2></div><div class="stats">${tile(r.length >= 1000 ? '1000+' : r.length, 'Reviews')}${tile(r.length ? Math.round(ok / r.length * 100) + '%' : 'None', 'Remembered')}${tile(due().length, 'Due now')}</div>
      ${st.quizState === 'ready' ? `<div class="sectionhead"><h2>Quizzes</h2></div><div class="stats">${tile(st.quizzes.length, 'Quizzes')}${tile(st.attempts.length, 'Attempts')}${tile(st.attempts.length ? Math.round(st.attempts.reduce((n, a) => n + Number(a.score), 0) / st.attempts.reduce((n, a) => n + a.total, 0) * 100) + '%' : 'None', 'Average score')}</div>` : ''}
      <div class="sectionhead"><h2>Your library</h2></div><div class="stats">${tile(count(st.notes, 'DSA'), 'Physiology notes')}${tile(count(st.notes, 'DSB'), 'Anatomy notes')}${tile(st.cards.length, 'Cards')}</div>
      <div class="sectionhead"><h2>Clinical logbook</h2></div><div class="stats">${tile(data.length, 'Entries')}${tile(data.reduce((n, x) => n + (Number(x.duration) || 0), 0).toLocaleString(undefined, { maximumFractionDigits: 2 }), 'Hours')}${tile(new Set(data.map(x => x.category)).size, 'Categories')}</div>`
  }
  function render() {
    if (!currentUser) return
    ({ home: renderHome, learning: renderLibrary, cards: renderCards, quizzes: renderQuizzes, assistant: () => { renderThread(); renderAsk() }, progress: renderProgress, plan: renderPlan })[page]?.()
  }

  // ---------- actions ----------
  const removeRow = async (table, id) => must(await supabaseClient.from(table).delete().eq('id', id).select('id'))
  const actions = {
    'sheet-close': () => closeSheet(), 'sheet-cancel': () => stopWork(),
    seg: el => el.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el)),
    reload: () => { st.error = ''; render(); loadAll() },
    'go-plan': () => { closeSheet(true); navigate('plan') }, 'go-assistant': () => navigate('assistant'), 'go-cards': () => navigate('cards'), 'go-quizzes': () => navigate('quizzes'), 'go-learning': () => navigate('learning'),
    'lib-tab': el => { st.tab = el.dataset.v; renderLibrary() }, 'lib-course': el => { st.course = el.dataset.v; renderLibrary() },
    'note-generate': () => generateNotesForm(), 'note-new': () => editNote({ title: '', content: '', tags: [], course: defaultCourse() }),
    'note-open': el => openNote(el.dataset.id), 'note-edit': el => editNote(find('notes', el.dataset.id)),
    'note-save': () => saveNote(sheet.now(), sheet.note),
    'note-delete': async el => {
      if (!confirm('Delete this note? This cannot be undone.')) return
      if (!await busy('Deleting…', () => removeRow('study_notes', el.dataset.id))) return
      st.notes = st.notes.filter(n => n.id !== el.dataset.id); closeSheet(true); notify('Note deleted')
    },
    'note-cards': el => cardsForm(['n:' + el.dataset.id]), 'note-quiz': el => quizForm(['n:' + el.dataset.id]),
    'note-quickcards': el => allowAi() && makeCards({ noteIds: [el.dataset.id], sourceIds: [], count: 10, difficulty: 'mixed' }),
    'notes-run': runNotes, 'draft-edit': () => editNote(sheet.draft),
    'draft-save': () => { const { title, course, content, tags } = sheet.draft; saveNote({ title, course, content, tags }, sheet.draft) },
    paste: pasteForm,
    'paste-save': async () => {
      const body = { course: segValue('course'), title: $('ptitle').value.trim(), text: $('ptext').value }
      if (!body.title || !body.text.trim()) return sheetError('Add a title and some text.')
      const r = await busy('Saving…', () => api('/api/sources', body))
      if (r) { st.sources.unshift(r.source); notify('Resource saved'); openSource(r.source.id) }
    },
    'source-open': el => openSource(el.dataset.id), 'chunks-more': el => { el.disabled = true; loadChunks(el.dataset.id, Number(el.dataset.v)) },
    'source-notes': el => generateNotesForm(['s:' + el.dataset.id]), 'source-cards': el => cardsForm(['s:' + el.dataset.id]), 'source-quiz': el => quizForm(['s:' + el.dataset.id]),
    'source-ask': el => { st.mode = 'ask'; st.ctx = { ids: ['s:' + el.dataset.id], sourcesOnly: false, from: '', to: '' }; closeSheet(true); navigate('assistant') },
    'source-course': async el => {
      try { Object.assign(find('sources', el.dataset.id), must(await supabaseClient.from('study_sources').update({ course: el.dataset.v }).eq('id', el.dataset.id).select().single())); actions.seg(el) } catch (e) { sheetError(e) }
    },
    'source-delete': async el => {
      const s = find('sources', el.dataset.id)
      if (!confirm('Delete this resource and its file? Notes and cards you made from it stay.')) return
      if (!await busy('Deleting…', async () => {
        if (s.storage_path) must(await supabaseClient.storage.from('study-materials').remove([s.storage_path]))
        return removeRow('study_sources', s.id)
      })) return
      st.sources = st.sources.filter(x => x.id !== s.id); closeSheet(true); notify('Resource deleted')
    },
    'cards-form': () => cardsForm(), 'cards-run': runCards, 'deck-save': saveDeck,
    'preview-remove': el => el.closest('.cardedit').remove(),
    'deck-open': el => { if (sheet?.unsaved?.() && !confirm('Go back without saving?')) return; openDeck(el.dataset.id) },
    'deck-new': () => openSheet('New deck', `${courseField(defaultCourse())}${field('Deck name', '<input id="dname" maxlength="200">')}`, '<button class="primary" data-act="deck-create">Create deck</button>'),
    'deck-create': async () => {
      const row = { title: $('dname').value.trim(), course: segValue('course') }
      if (!row.title) return sheetError('Give the deck a name first.')
      const d = await busy('Saving…', async () => must(await supabaseClient.from('flashcard_decks').insert(row).select().single()))
      if (d) { st.decks.unshift(d); editCard(d.id) }
    },
    'deck-rename': async el => {
      const d = find('decks', el.dataset.id), title = prompt('Deck name', d.title)?.trim().slice(0, 200)
      if (!title || title === d.title) return
      const r = await busy('Saving…', async () => must(await supabaseClient.from('flashcard_decks').update({ title }).eq('id', d.id).select().single()))
      if (r) { d.title = r.title; $('sheettitle').textContent = r.title }
    },
    'deck-delete': async el => {
      if (!confirm('Delete this deck, its cards and their review history? This cannot be undone.')) return
      if (!await busy('Deleting…', () => removeRow('flashcard_decks', el.dataset.id))) return
      st.decks = st.decks.filter(d => d.id !== el.dataset.id); st.cards = st.cards.filter(c => c.deck_id !== el.dataset.id); closeSheet(true); notify('Deck deleted')
    },
    'card-new': el => editCard(el.dataset.id), 'card-edit': el => editCard(sheet.deck.id, sheet.cards.find(c => c.id === el.dataset.id)), 'card-save': saveCard,
    'card-delete': async el => {
      const deck = sheet.deck.id
      if (!confirm('Delete this card?')) return
      if (!await busy('Deleting…', () => removeRow('flashcards', el.dataset.id))) return
      st.cards = st.cards.filter(c => c.id !== el.dataset.id); openDeck(deck)
    },
    review: el => startReview(el.dataset.id), practise: el => startReview(el.dataset.id, true), rate: el => rate(el.dataset.v),
    'show-answer': () => { sheet.shown = true; showCard() }, 'practise-next': () => { sheet.queue.shift(); sheet.done++; sheet.shown = false; showCard() },
    mode: el => { st.mode = el.dataset.v; renderAsk() }, context: contextForm,
    'context-save': () => { st.ctx = { ids: picked(), sourcesOnly: $('only').checked, from: $('pfrom').value, to: $('pto').value }; if (st.ctx.sourcesOnly && !st.ctx.ids.length) return sheetError('Choose some material, or turn off “only this material”.'); closeSheet(true) },
    'ask-cancel': () => st.asking?.abort(),
    retry: el => { if (st.asking) return; const [t] = st.thread.splice(el.dataset.i, 1); ask(t.body, t.label) },
    followup: el => { const last = st.thread.findLast(t => t.r?.mode === 'ask'); ask({ ...last.body, question: el.dataset.v }, el.dataset.v) },
    'thread-clear': () => { st.thread = []; renderThread(); renderAsk() },
    'quiz-form': () => quizForm(), 'quiz-run': runQuiz, 'quiz-save': saveQuiz, 'quiz-open': el => openQuiz(el.dataset.id), 'attempt-open': el => openAttempt(el.dataset.id),
    'quiz-reload': () => { st.quizState = 'loading'; render(); loadQuizzes() },
    'quiz-start': async el => { const q = await busy('Loading…', () => loadQuiz(el.dataset.id)); if (q) startQuiz(q) },
    'quiz-pick': el => { sheet.answers[sheet.at] = { choice: Number(el.dataset.v) }; sheet.shown = true; showQuestion() },
    'quiz-show': () => { sheet.answers[sheet.at] = { text: $('qanswer').value.trim() }; sheet.shown = true; showQuestion() },
    'quiz-mark': el => { sheet.answers[sheet.at].mark = Number(el.dataset.v); showQuestion() }, 'quiz-next': nextQuestion,
    'quiz-delete': async el => {
      if (!confirm('Delete this quiz and its results? This cannot be undone.')) return
      if (!await busy('Deleting…', () => removeRow('quizzes', el.dataset.id))) return
      st.quizzes = st.quizzes.filter(q => q.id !== el.dataset.id); st.attempts = st.attempts.filter(a => a.quiz_id !== el.dataset.id); closeSheet(true); notify('Quiz deleted')
    },
    'answer-save': el => saveAnswer(el.dataset.i, el),
    'plan-refresh': el => { el.disabled = true; loadPlan() },
  }
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]')
    if (el && !el.disabled && currentUser) actions[el.dataset.act]?.(el)
  })
  document.addEventListener('change', e => {
    const t = e.target
    if (t.dataset.upload) onUpload(t)
    else if (t.name === 'src' && t.checked && picked().length > MAX_ITEMS) { t.checked = false; notify(`Choose up to ${MAX_ITEMS} at a time`) }
    else if (t.id === 'plandays') st.days = Number(t.value)
    else if (t.id === 'planmins') st.minutes = Number(t.value)
  })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet) closeSheet() })
  addEventListener('beforeunload', e => { if (sheet?.unsaved?.()) e.preventDefault() })
  $('libsearch').addEventListener('input', e => { st.q = e.target.value; renderLibrary() })
  $('askform').addEventListener('submit', e => { e.preventDefault(); submitAsk() })
  // Coming back from another app: check the plan again rather than assuming anything changed.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && currentUser && st.ent && !st.ent.premium) loadPlan() })

  return {
    recheck: () => currentUser && loadPlan(),
    hasPlus: () => st.ent?.premium === true,
    onPage(p) { page = p; if (currentUser) { render(); if (p === 'plan') loadPlan() } },
    onSession(user) { st.asking?.abort(); closeSheet(true); st = fresh(); $('libsearch').value = ''; if ($('question')) $('question').value = ''; if (!user) { ['thread', 'library', 'cardsbody', 'homestudy', 'quizbody', 'aiusage', 'progressbody', 'askform'].forEach(id => { $(id).innerHTML = '' }); return } render(); loadAll(); loadQuizzes(); loadPlan() },
  }
})()
