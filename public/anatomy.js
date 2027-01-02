// Anatomy Lab: name numbered structures on real anatomical plates. Part of Student Plus: the plates, pins and notes
// come from /api/lab through plus.js, which also shows the locked page. Practice progress stays in this browser tab.
window.Anatomy = (() => {
  const $ = id => document.getElementById(id)
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

  // ---------- content ----------
  let TOPICS = [] // from the server, once it has checked the plan; see start()
  const NEXT = [['Cranial nerves', 'Course, foramina and supply']]
  const SOURCES = [
    ['Sobotta J, McMurrich JP. Atlas and Text-book of Human Anatomy, vol. 1. Philadelphia: Saunders; 1914.', 'The drawings of bones and muscles, and the labels used to place their pins. Out of copyright; scan from the Internet Archive.', 'https://archive.org/details/atlastextbookofh01sobouoft'],
    ['Sobotta J, McMurrich JP. Atlas and Text-book of Human Anatomy, vol. 3. Philadelphia: Saunders; 1907, reprinted 1914.', 'The drawings of arteries and veins, and the labels used to place their pins. Out of copyright; scan from the Internet Archive.', 'https://archive.org/details/atlasandtextboo02thomgoog'],
    ['Gray H. Anatomy of the Human Body, 20th ed. Philadelphia: Lea & Febiger; 1918.', 'Second check on the mandible and skull base (Figs. 176, 177, 187, 190 and 193), and the course of the mandibular canal. Public domain.', 'https://archive.org/details/anatomyofhumanbo1918gray']
  ]
  function prepare(topics) {
    for (const t of topics) for (const v of t.views) {
      v.topic = t.id; v.key = `${t.id}/${v.id}`
      v.pins = v.pins.map(([name, x, y, note, also, side]) => ({ id: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, ''), name, x, y, note, also, side: side || (x < v.w / 2 ? 'l' : 'r') }))
      // Numbered down the left, then down the right, which is how the badges are laid out.
      v.pins.sort((a, b) => a.side.localeCompare(b.side) || a.y - b.y).forEach((p, i) => { p.n = i + 1 })
    }
    return topics
  }

  // ---------- answers and scoring ----------
  const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim()
  const pool = view => TOPICS.find(t => t.id === view.topic).views.flatMap(v => v.pins)
  function distance(a, b) {
    let row = [...b].map((_, i) => i + 1)
    row.unshift(0)
    for (let i = 1; i <= a.length; i++) {
      const next = [i]
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      row = next
    }
    return row[b.length]
  }
  const nearest = (said, pin) => Math.min(...[pin.name, ...pin.also].map(n => distance(said, plain(n))))
  /** Exact names and accepted synonyms, or a small slip in a long word, unless it is closer to another structure. */
  function matches(view, pin, text) {
    const said = plain(text); if (!said) return false
    const off = nearest(said, pin)
    if (!off) return true
    if (off > (said.length >= 12 ? 2 : said.length >= 7 ? 1 : 0)) return false
    return pool(view).every(p => p.name === pin.name || nearest(said, p) > off)
  }
  /** The right name and three others from the same plate, in an order that does not change between visits. */
  function options(view, pin) {
    const seed = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
    const order = list => [...list].sort((a, b) => seed(pin.id + a) - seed(pin.id + b))
    // Leave out anything that would also be a fair answer, such as the condylar process for its head.
    const names = pins => order(new Set(pins.filter(p => p.name !== pin.name && !matches(view, pin, p.name) && !p.also.some(a => pin.also.includes(a))).map(p => p.name)))
    const near = names(view.pins)
    return order([pin.name, ...[...near, ...names(pool(view)).filter(n => !near.includes(n))].slice(0, 3)])
  }
  function score(view, answers) {
    const done = view.pins.filter(p => answers[p.id]), right = done.filter(p => answers[p.id].ok).length
    return { total: view.pins.length, done: done.length, right, missed: done.length - right, left: view.pins.length - done.length }
  }

  // ---------- layout ----------
  /** Where the plate and the badges go, in CSS pixels. Badges sit outside the plate so they never cover it. */
  function layout(view, width, margin, gap = 48) {
    const w = width - margin * 2, k = w / view.w, tall = Math.max(...['l', 'r'].map(s => view.pins.filter(p => p.side === s).length)) * gap
    const h = Math.max(view.h * k, tall), top = (h - view.h * k) / 2, pins = []
    for (const side of ['l', 'r']) {
      const col = view.pins.filter(p => p.side === side).map(p => ({ id: p.id, side, x: margin + p.x * k, y: top + p.y * k }))
      let at = gap / 2
      for (const p of col) { p.by = Math.max(p.y, at); at = p.by + gap }
      at = h - gap / 2
      for (const p of [...col].reverse()) { p.by = Math.min(p.by, at); at = p.by - gap }
      for (const p of col) p.bx = side === 'l' ? margin - 26 : width - margin + 26
      pins.push(...col)
    }
    return { width, height: h, left: margin, top, w, h: view.h * k, k, pins }
  }

  // ---------- page ----------
  const MODES = [['learn', 'Learn'], ['labels', 'Labels'], ['practice', 'Practice']]
  let view = null, mode = 'learn', active = null, typing = false, zoomed = false, bound = false, shown = false, drawn = 0, owner = null, saved = {}
  const user = () => typeof currentUser === 'undefined' || !currentUser ? 'guest' : currentUser.id
  const store = () => `dentalos.anatomy.${owner}`
  function load() {
    if (owner === user()) return
    owner = user(); view = null; active = null; saved = {}
    try { saved = JSON.parse(sessionStorage.getItem(store())) || {} } catch { /* private mode: progress lasts until the page closes */ }
  }
  function keep() { try { sessionStorage.setItem(store(), JSON.stringify(saved)) } catch { /* see load */ } }
  const answers = (v = view) => saved[v.key] ||= {}
  // Plates need the sign-in token, so they are fetched once each and shown from memory.
  const plates = new Map()
  function plate(name) {
    if (!plates.has(name)) plates.set(name, window.Plus.plate(name).then(b => URL.createObjectURL(b)).catch(e => { plates.delete(name); throw e }))
    return plates.get(name)
  }
  function paint(root) {
    for (const el of root.querySelectorAll('[data-plate]')) {
      plate(el.dataset.plate).then(url => el.setAttribute(el.tagName === 'IMG' ? 'src' : 'href', url), () => el.dispatchEvent(new Event('error')))
    }
  }
  const pinOf = id => view.pins.find(p => p.id === id)
  const press = (label, attrs, on) => `<button type="button" ${attrs} aria-pressed="${!!on}">${label}</button>`
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

  function landing() {
    $('anatomyhead').hidden = false
    $('anatomybody').innerHTML = `<div class="labcards">${TOPICS.map(t => {
      const s = t.views.map(v => score(v, answers(v))).reduce((a, b) => ({ total: a.total + b.total, done: a.done + b.done, right: a.right + b.right }))
      return `<button type="button" class="labcard" data-topic="${t.id}"><img data-plate="${t.views[0].img}" alt="" width="${t.views[0].w}" height="${t.views[0].h}" style="object-position:${t.thumb}"><span><b>${esc(t.name)}</b><em>${esc(t.about)}</em><small>${t.views.length === 1 ? '1 view' : t.views.length + ' views'} · ${s.total} markers${s.done ? ` · ${s.right} of ${s.total} correct` : ''}</small></span></button>`
    }).join('')}</div>
    <div class="sectionhead"><h2>Coming next</h2></div><ul class="labnext">${NEXT.map(([n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join('')}</ul>${sources()}`
    paint($('anatomybody'))
  }
  const sources = () => `<details class="labsources"><summary>Sources and anatomical references</summary>${SOURCES.map(([ref, use, url]) => `<p>${esc(ref)} <br>${esc(use)} <a href="${url}" target="_blank" rel="noopener">Open the source</a></p>`).join('')}
    <p>Older names have been updated to current terms. The notes are short study summaries written for DentalOS; they have not been reviewed by the authors above or by your university. Bones vary, so check details against your course material.</p></details>`

  function open(next, how = mode) {
    const other = view?.topic !== next.topic
    view = next; mode = how; zoomed = false
    active = mode === 'practice' ? (view.pins.find(p => !answers()[p.id]) || null)?.id || null : null
    const t = TOPICS.find(t => t.id === view.topic)
    $('anatomyhead').hidden = true
    $('anatomybody').innerHTML = `<button type="button" class="ghost labback" data-lab="home">← All topics</button>
      <h1 id="labtitle" tabindex="-1">${esc(t.name)}</h1>
      ${t.views.length > 1 ? `<div class="chips labviews" role="group" aria-label="View">${t.views.map(v => press(v.name, `data-view="${v.id}"`, v === view)).join('')}</div>` : ''}
      <div class="seg" role="group" aria-label="Mode">${MODES.map(([m, label]) => press(label, `data-mode="${m}"`, m === mode)).join('')}</div>
      <div class="labgrid ${mode}"><div><div class="labscroll" id="labscroll"><div class="labfig" id="labfig"></div></div>
        <div class="labtools"><span>${esc(view.hint)}${view.aside && mode !== 'practice' ? ' ' + esc(view.aside) : ''}</span><button type="button" class="outline" id="labzoom" aria-pressed="false">Enlarge</button></div>
        ${view.schematic ? `<div class="note warn">${esc(view.schematic)}</div>` : ''}<p class="labcredit">${esc(view.source)}</p></div>
        <div id="labpanel"></div></div>${sources()}`
    figure(); panel()
    // `hint` shows in every mode, so it must not name anything pinned; `aside` is hidden in Practice.
    if (other) { scrollTo(0, 0); $('labtitle').focus({ preventScroll: true }) }
  }

  function figure() {
    const box = $('labscroll'); drawn = box.clientWidth
    if (!drawn) return
    const names = mode === 'labels' && drawn >= 560
    const L = layout(view, zoomed ? drawn * 2 : drawn, names ? 170 : 50)
    const at = id => L.pins.find(p => p.id === id)
    $('labfig').style.cssText = `width:${L.width}px;height:${L.height}px`
    $('labfig').innerHTML = `<div class="skel labload" id="labload" style="left:${L.left}px;top:${L.top}px;width:${L.w}px;height:${L.h}px"></div>
      <img id="labimg" data-plate="${view.img}" alt="${esc(view.alt)}" draggable="false" style="left:${L.left}px;top:${L.top}px;width:${L.w}px;height:${L.h}px">
      <svg class="lablines" width="${L.width}" height="${L.height}" aria-hidden="true">
        ${view.line ? `<path class="canal" transform="translate(${L.left} ${L.top}) scale(${L.k})" d="${view.line}"/>` : ''}
        ${L.pins.map(p => `<g data-line="${p.id}"><path class="halo" d="M${p.bx} ${p.by}L${p.x} ${p.y}"/><path d="M${p.bx} ${p.by}L${p.x} ${p.y}"/><circle cx="${p.x}" cy="${p.y}" r="4.5"/></g>`).join('')}</svg>
      ${view.pins.map(p => { const q = at(p.id); return `<button type="button" class="pin" data-pin="${p.id}" style="left:${q.bx}px;top:${q.by}px"><i>${p.n}</i></button>${names ? `<span class="pinname ${q.side}" aria-hidden="true" style="top:${q.by}px">${esc(p.name).replace(/(cleido|retro|stylo|occipito)(?=[mf])/gi, '$1&shy;')}</span>` : ''}` }).join('')}`
    const img = $('labimg'), box2 = $('labfig')
    img.onload = () => $('labload')?.remove()
    img.onerror = () => { box2.style.cssText = ''; box2.innerHTML = '<div class="err" role="alert">This picture did not load. Check your connection.<br><button type="button" class="outline" data-lab="reload">Try again</button></div>' }
    paint(box2)
    $('labzoom').textContent = zoomed ? 'Fit to screen' : 'Enlarge'; $('labzoom').setAttribute('aria-pressed', String(zoomed))
    mark()
    if (zoomed) { const p = at(active) || { x: L.width / 2, y: 0 }; box.scrollLeft = p.x - drawn / 2 }
  }
  function mark() {
    for (const p of view.pins) {
      const b = document.querySelector(`#labfig [data-pin="${p.id}"]`), g = document.querySelector(`#labfig [data-line="${p.id}"]`), a = mode === 'practice' && answers()[p.id]
      if (!b) return
      const on = p.id === active, state = a ? (a.ok ? 'right' : 'wrong') : ''
      b.className = `pin ${on ? 'on' : ''} ${state}`; g.setAttribute('class', `${on ? 'on' : ''} ${state}`)
      b.firstChild.textContent = a ? (a.ok ? '✓' : '✕') : p.n
      b.setAttribute('aria-pressed', String(on))
      b.setAttribute('aria-label', mode === 'practice' ? `Marker ${p.n}, ${a ? `${a.ok ? 'correct' : 'missed'}: ${p.name}` : 'not answered'}` : mode === 'labels' || on ? `Marker ${p.n}: ${p.name}` : `Marker ${p.n}, show name`)
    }
  }

  /** A magnified piece of the same plate around the pin: small foramina are hard to see on a phone. */
  function closeup(p) {
    const r = Math.min(view.h, view.w) * .15
    return `<svg class="labclose" viewBox="${p.x - r * 1.9} ${p.y - r} ${r * 3.8} ${r * 2}" role="img" aria-label="Close-up of marker ${p.n}"><image data-plate="${view.img}" width="${view.w}" height="${view.h}"/>${view.line ? `<path class="canal" d="${view.line}"/>` : ''}<circle class="halo" cx="${p.x}" cy="${p.y}" r="${r * .17}"/><circle cx="${p.x}" cy="${p.y}" r="${r * .17}"/></svg>`
  }
  function panel() { fillPanel(); paint($('labpanel')) }
  function fillPanel() {
    const p = active && pinOf(active), box = $('labpanel')
    if (mode === 'labels') {
      box.innerHTML = `<div class="panel"><h2>Key</h2><ol class="labkey">${view.pins.map(q => `<li><button type="button" data-pin="${q.id}" aria-pressed="${q.id === active}"><i>${q.n}</i>${esc(q.name)}</button></li>`).join('')}</ol></div>${p ? `<div class="panel" id="labfact">${closeup(p)}<h2>${p.n}. ${esc(p.name)}</h2><p>${esc(p.note)}</p></div>` : ''}`
    } else if (mode === 'learn') {
      box.innerHTML = `<div class="panel" id="labfact" aria-live="polite">${p ? `${closeup(p)}<h2>${p.n}. ${esc(p.name)}</h2><p>${esc(p.note)}</p><div class="row"><button type="button" class="outline" data-step="-1">Previous</button><button type="button" class="outline" data-step="1">Next</button></div>`
        : `<h2>Tap a number</h2><p>Say the name to yourself first, then tap to check. There are ${view.pins.length} markers on this view.</p><button type="button" class="outline" data-step="1">Start at 1</button>`}</div>`
    } else quiz(box, p)
  }
  function quiz(box, p) {
    const s = score(view, answers()), a = p && answers()[p.id]
    const head = `<div class="labscore"><b>${s.right} correct</b><span>${s.done} of ${s.total} answered</span></div><div class="meter" role="progressbar" aria-label="Markers answered" aria-valuemin="0" aria-valuemax="${s.total}" aria-valuenow="${s.done}"><i style="width:${s.done / s.total * 100}%"></i></div>`
    const again = `<div class="row">${s.missed ? `<button type="button" class="${s.left ? 'outline' : 'primary'}" data-lab="retry">Retry ${s.missed} missed</button>` : ''}${s.done ? '<button type="button" class="outline" data-lab="reset">Reset</button>' : ''}</div>`
    const finish = s.left ? '' : `<div class="panel labdone"><h2>${s.missed ? `${s.right} of ${s.total} correct` : 'All correct'}</h2><p>${s.missed ? 'Tap a ✕ to see what it was, or go again on the ones you missed.' : 'You named every marker on this view.'}</p>${again}</div>`
    let body = ''
    if (p && a) body = `<div class="panel" id="labfact">${closeup(p)}<div role="status"><p class="labverdict ${a.ok ? 'right' : 'wrong'}">${a.ok ? '✓ Correct' : '✕ Not this one'}</p><h2>${p.n}. ${esc(p.name)}</h2>${a.ok ? '' : `<p>You answered: ${esc(a.said)}</p>`}<p>${esc(p.note)}</p></div>${s.left ? '<button type="button" class="primary" data-lab="next">Next marker</button>' : ''}</div>`
    else if (p) body = `<div class="panel" id="labfact">${closeup(p)}<h2>What is marker ${p.n}?</h2>${typing
      ? `<form id="labform"><label class="field"><span>Your answer</span><input id="labsaid" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" maxlength="80"></label><button class="primary">Check</button></form>`
      : options(view, p).map(o => `<button type="button" class="opt" data-answer="${esc(o)}">${esc(o)}</button>`).join('')}
      <button type="button" class="ghost" data-lab="typing">${typing ? 'Choose from a list instead' : 'Type the answer instead'}</button></div>`
    box.innerHTML = `<div class="labprogress">${head}</div>${finish}${body}${finish ? '' : again}`
  }

  // ---------- actions ----------
  function choose(id, from) {
    active = id; mark(); panel()
    if (zoomed) $('labscroll').scrollTo({ left: parseFloat(document.querySelector(`#labfig [data-line="${id}"] circle`).getAttribute('cx')) - drawn / 2, behavior: calm() })
    if (from === 'key') document.querySelector(`.labkey [data-pin="${id}"]`).focus({ preventScroll: true })
    $('labfact')?.scrollIntoView({ block: 'nearest', behavior: calm() })
  }
  function answer(text) {
    const p = pinOf(active); if (!p || answers()[p.id] || !plain(text)) return
    answers()[p.id] = { ok: matches(view, p, text), said: text.trim() }
    keep(); mark(); panel()
    const next = document.querySelector('[data-lab="next"]') || document.querySelector('.labdone button'); next?.focus({ preventScroll: true })
    $('labfact').scrollIntoView({ block: 'nearest', behavior: calm() })
  }
  function step(by) {
    const at = view.pins.findIndex(p => p.id === active), n = view.pins.length
    choose(view.pins[at < 0 ? 0 : (at + by + n) % n].id)
    document.querySelector(`#labpanel [data-step="${by}"]`).focus({ preventScroll: true })
  }
  function nextOpen() {
    const at = view.pins.findIndex(p => p.id === active), order = [...view.pins.slice(at + 1), ...view.pins.slice(0, at + 1)]
    const p = order.find(p => !answers()[p.id]); if (!p) return
    choose(p.id); (typing ? $('labsaid') : document.querySelector('#labpanel .opt'))?.focus({ preventScroll: true })
  }
  const acts = {
    home() { const t = view.topic; view = null; landing(); scrollTo(0, 0); document.querySelector(`[data-topic="${t}"]`).focus({ preventScroll: true }) },
    reload: figure, next: nextOpen,
    typing() { typing = !typing; panel(); (typing ? $('labsaid') : document.querySelector('#labpanel .opt')).focus({ preventScroll: true }) },
    retry() { for (const p of view.pins) if (answers()[p.id]?.ok === false) delete answers()[p.id]; keep(); active = null; nextOpen() },
    reset() { saved[view.key] = {}; keep(); active = null; nextOpen() }
  }
  function bind() {
    const root = $('page-anatomy')
    root.addEventListener('click', e => {
      const b = e.target.closest('button'), d = b?.dataset
      if (!b) {
        // A tap on the plate picks the closest marked point, if one is near.
        const fig = e.target.closest('#labfig'); if (!fig || !$('labimg')) return
        const box = fig.getBoundingClientRect(), near = [...fig.querySelectorAll('[data-line]')].map(g => { const c = g.querySelector('circle'); return [Math.hypot(c.getAttribute('cx') - (e.clientX - box.left), c.getAttribute('cy') - (e.clientY - box.top)), g.dataset.line] }).sort((a, b) => a[0] - b[0])[0]
        if (near[0] < 26) choose(near[1])
      } else if (d.topic) open(TOPICS.find(t => t.id === d.topic).views[0])
      else if (d.view || d.mode) {
        open(d.view ? TOPICS.find(t => t.id === view.topic).views.find(v => v.id === d.view) : view, d.mode || mode)
        document.querySelector(d.view ? `#page-anatomy [data-view="${d.view}"]` : `#page-anatomy [data-mode="${d.mode}"]`).focus({ preventScroll: true })
      }
      else if (d.pin) choose(d.pin, b.closest('.labkey') && 'key')
      else if (d.step) step(+d.step)
      else if (d.answer) answer(d.answer)
      else if (b.id === 'labzoom') { zoomed = !zoomed; figure() }
      else if (d.lab) acts[d.lab]()
    })
    root.addEventListener('submit', e => { e.preventDefault(); answer($('labsaid').value) })
    new ResizeObserver(() => { if (view && $('labscroll') && $('labscroll').clientWidth && $('labscroll').clientWidth !== drawn) figure() }).observe(root)
  }

  return {
    get TOPICS() { return TOPICS }, SOURCES, NEXT, matches, options, score, layout,
    /** The server has checked the plan and sent the content. */
    start(content) { TOPICS = prepare(content.topics); this.onPage(shown ? 'anatomy' : '') },
    /** Signed out, or no longer on Student Plus: forget the content. */
    stop() {
      for (const p of plates.values()) p.then(URL.revokeObjectURL, () => {})
      plates.clear(); TOPICS = []; view = null; active = null
      $('anatomybody').innerHTML = ''; $('anatomyhead').hidden = false
    },
    onPage(p) {
      shown = p === 'anatomy'
      if (!shown || !TOPICS.length) return
      if (!bound) { bound = true; bind() }
      load()
      view ? open(view) : landing()
    },
    /** The page can be drawn before the account is known; switch to that account's progress once it is. */
    onSession() {
      if (owner === user()) return
      load()
      if (shown && TOPICS.length) landing()
    }
  }
})()
