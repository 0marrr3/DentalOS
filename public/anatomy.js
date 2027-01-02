// Anatomy Lab: name numbered structures on real anatomical plates. Free to every signed-in student, like
// notes and 3D teeth. Nothing is sent or saved online; progress stays in this browser tab.
// Each pin is [name, x, y, note, other accepted answers, side?] in pixels of its plate. Positions were checked
// against the labelled versions of the same plates (see SOURCES), so move a pin only with the source open.
window.Anatomy = (() => {
  const $ = id => document.getElementById(id)
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

  // ---------- content ----------
  const SOBOTTA = 'Sobotta & McMurrich 1914'
  const TOPICS = [
    {
      id: 'skull', name: 'Skull & cranial base', about: 'The foramina, fissures and canals, and what passes through each.', thumb: '50% 46%',
      views: [
        {
          id: 'inferior', name: 'From below', img: 'skull-inferior', w: 1300, h: 1771, alt: 'Base of the skull seen from below, teeth at the top', source: `${SOBOTTA}, Fig. 41; labels checked against Fig. 42`,
          hint: 'The front of the skull is at the top. A thin rod has been passed through one canal to show its course.',
          pins: [
            ['Incisive foramen', 641, 128, 'Opens behind the upper central incisors. Carries the nasopalatine nerves and branches of the sphenopalatine and greater palatine vessels.', ['incisive fossa', 'incisive canal'], 'r'],
            ['Zygomatic arch', 1197, 526, 'The temporal process of the zygomatic bone joined to the zygomatic process of the temporal bone. The masseter arises from it.', ['zygoma']],
            ['Mandibular fossa', 1112, 778, 'The hollow in the temporal bone that receives the head of the mandible at the temporomandibular joint.', ['glenoid fossa']],
            ['Foramen ovale', 888, 765, 'Carries the mandibular nerve (V3) out of the skull, with the accessory meningeal artery and usually the lesser petrosal nerve.', ['oval foramen']],
            ['Foramen spinosum', 348, 784, 'Just behind and lateral to the foramen ovale. Carries the middle meningeal artery and the meningeal branch of V3.', []],
            ['Foramen lacerum', 524, 806, 'Filled by cartilage in life. The internal carotid artery passes across its upper part rather than down through it.', []],
            ['Carotid canal', 369, 874, 'The round opening in front of the jugular fossa. The internal carotid artery and its sympathetic plexus enter here.', ['external opening of carotid canal', 'carotid foramen']],
            ['Jugular fossa', 334, 938, 'Holds the superior bulb of the internal jugular vein. The jugular foramen opens from its depth; see it clearly in the view from above.', []],
            ['Hypoglossal canal', 871, 917, 'Above the occipital condyle. The rod shows its course. Carries the hypoglossal nerve (XII).', ['anterior condylar canal']],
            ['Styloid process', 1039, 915, 'A slender spike of temporal bone. Stylohyoid, styloglossus and stylopharyngeus arise from it.', []],
            ['Stylomastoid foramen', 249, 961, 'Between the styloid and mastoid processes. The facial nerve (VII) leaves the skull here.', []],
            ['Mastoid process', 1181, 1012, 'The bony lump behind the ear. Sternocleidomastoid attaches to it.', ['mastoid']],
            ['Occipital condyle', 476, 998, 'Rests on the atlas (C1) and allows nodding.', ['condyle of occipital bone']],
            ['Foramen magnum', 655, 1112, 'The brainstem meets the spinal cord here. Also carries the vertebral arteries and the spinal roots of the accessory nerve (XI).', []]
          ]
        },
        {
          id: 'superior', name: 'From above', img: 'skull-superior', w: 1300, h: 1587, alt: 'Floor of the cranial cavity seen from above, front of the skull at the top', source: `${SOBOTTA}, Fig. 44; labels checked against Fig. 43`,
          hint: 'The skull cap has been removed. The front of the skull is at the top.',
          aside: 'The superior orbital fissure is hidden under the lesser wing here, so it is in the orbit view.',
          pins: [
            ['Cribriform plate', 611, 339, 'Part of the ethmoid. The olfactory nerve fibres (I) pass through its small holes.', ['cribriform plate of ethmoid']],
            ['Optic canal', 546, 593, 'Passes through the root of the lesser wing of the sphenoid. Carries the optic nerve (II) and the ophthalmic artery.', ['optic foramen']],
            ['Foramen rotundum', 452, 671, 'In the greater wing of the sphenoid. Carries the maxillary nerve (V2) to the pterygopalatine fossa.', ['round foramen']],
            ['Foramen ovale', 868, 766, 'The largest oval opening in the greater wing. Carries the mandibular nerve (V3).', ['oval foramen']],
            ['Foramen spinosum', 924, 823, 'The small hole behind and lateral to the foramen ovale. Carries the middle meningeal artery.', []],
            ['Foramen lacerum', 835, 809, 'At the tip of the petrous temporal bone. Closed by cartilage in life; the internal carotid artery passes across its upper part.', []],
            ['Sella turcica', 641, 675, 'The saddle on the body of the sphenoid. Its hollow, the hypophyseal fossa, holds the pituitary gland.', ['hypophyseal fossa', 'pituitary fossa', 'sella'], 'r'],
            ['Internal acoustic meatus', 421, 939, 'On the back of the petrous temporal bone. Carries the facial (VII) and vestibulocochlear (VIII) nerves and the labyrinthine artery.', ['internal auditory meatus', 'internal acoustic canal', 'internal auditory canal', 'iam']],
            ['Jugular foramen', 887, 1006, 'Between the petrous temporal and occipital bones. Carries nerves IX, X and XI, and the sigmoid sinus leaves here as the internal jugular vein.', []],
            ['Foramen magnum', 629, 1154, 'The brainstem meets the spinal cord here. Also carries the vertebral arteries and the spinal roots of the accessory nerve (XI).', [], 'l']
          ]
        },
        {
          id: 'orbit', name: 'Orbit', img: 'orbit', w: 1300, h: 560, alt: 'Both orbits seen from the front', source: `${SOBOTTA}, detail of Fig. 37; labels checked against Fig. 38`,
          hint: 'The skull faces you, so its right side is on your left.',
          aside: 'The optic canal lies deep to the inner end of the superior orbital fissure. It is not clear in this drawing, so it is pinned only in the view from above.',
          pins: [
            ['Superior orbital fissure', 437,195, 'Between the lesser and greater wings of the sphenoid. Carries nerves III, IV and VI, the branches of V1 and the superior ophthalmic vein.', ['sphenoidal fissure', 'sof']],
            ['Inferior orbital fissure', 325,402, 'Between the greater wing and the maxilla. Carries the zygomatic nerve, infraorbital vessels and, along its edge, the infraorbital nerve.', ['iof', 'sphenomaxillary fissure']],
            ['Greater wing of sphenoid', 1030,290, 'Forms the back part of the lateral wall of the orbit.', ['greater wing', 'greater wing of the sphenoid', 'sphenoid', 'sphenoid bone']],
            ['Frontal bone (orbital plate)', 960,95, 'Forms most of the roof of the orbit.', ['frontal bone', 'orbital plate of frontal bone', 'orbital plate']],
            ['Zygomatic bone', 90,300, 'Forms the cheek, and the front of the lateral wall of the orbit.', ['zygoma', 'malar bone', 'cheek bone', 'cheekbone']],
            ['Lacrimal bone', 814,232, 'A thin bone on the medial wall. With the maxilla it forms the fossa for the lacrimal sac.', ['lachrymal bone', 'lacrimal']]
          ]
        }
      ]
    },
    {
      id: 'mandible', name: 'Mandible', about: 'Outer and inner surfaces, and the path of the inferior alveolar nerve.', thumb: '50% 50%',
      views: [
        {
          id: 'lateral', name: 'Lateral', img: 'mandible-lateral', w: 1300, h: 1009, alt: 'Mandible seen from its outer side', source: `${SOBOTTA}, Fig. 91; printed captions and pointer lines removed`,
          hint: 'The far side of the jaw shows behind. Every pin is on the near side.',
          pins: [
            ['Coronoid process', 838, 218, 'The temporalis muscle inserts here.', ['coronoid'], 'l'],
            ['Mandibular notch', 996, 368, 'The dip between the coronoid and condylar processes. The masseteric nerve and vessels cross it.', ['sigmoid notch', 'coronoid notch of mandible', 'notch of mandible']],
            ['Head of mandible (condyle)', 1189, 278, 'The rounded top of the condylar process. It meets the articular disc of the temporomandibular joint.', ['head of mandible', 'head of the mandible', 'condyle', 'condylar head', 'mandibular condyle', 'condylar process', 'head of condylar process', 'mandibular head']],
            ['Neck of mandible', 1155, 376, 'The narrow part below the head. Part of the lateral pterygoid inserts on its front.', ['neck', 'neck of the mandible', 'condylar neck', 'neck of condyle', 'neck of condylar process']],
            ['Ramus', 966, 573, 'The upright part of the mandible. The masseter covers and inserts on its outer surface.', ['ramus of mandible', 'mandibular ramus', 'ramus of the mandible']],
            ['Angle', 941, 888, 'Where the lower border meets the back of the ramus. The masseter attaches outside and medial pterygoid inside.', ['angle of mandible', 'mandibular angle', 'angle of the mandible', 'gonial angle', 'gonion']],
            ['Oblique line', 748, 558, 'Runs down and forward from the front edge of the ramus.', ['external oblique line', 'external oblique ridge', 'oblique ridge'], 'l'],
            ['Alveolar process', 402, 671, 'The part of the body that holds the tooth sockets. It is lost gradually after teeth are removed.', ['alveolar part', 'alveolar bone', 'alveolar ridge', 'alveolar border', 'alveolar part of mandible']],
            ['Mental foramen', 252, 778, 'Usually below the second premolar or between the premolars. The mental nerve and vessels leave the bone here.', []],
            ['Body', 505, 847, 'The horizontal part of the mandible that carries the teeth.', ['body of mandible', 'mandibular body', 'body of the mandible']],
            ['Mental protuberance', 53, 855, 'The bony point of the chin, in the midline.', ['chin', 'mental eminence']]
          ]
        },
        {
          id: 'medial', name: 'Medial', img: 'mandible-medial', w: 1400, h: 905, alt: 'Half of the mandible seen from its inner side, cut through the midline', source: `${SOBOTTA}, Fig. 93; printed captions and pointer lines removed`,
          hint: 'The jaw is cut at the midline, on the left of the picture. You are looking at its tongue side.',
          pins: [
            ['Coronoid process', 935, 80, 'The temporalis muscle inserts on its tip, edges and inner surface.', ['coronoid'], 'l'],
            ['Mandibular notch', 1105, 231, 'The dip between the coronoid and condylar processes.', ['sigmoid notch', 'notch of mandible']],
            ['Condylar process', 1287, 101, 'Made up of the head and neck. The head forms the lower half of the temporomandibular joint.', ['condyle', 'condyloid process', 'condylar head', 'head of mandible', 'mandibular condyle']],
            ['Lingula', 1044, 358, 'A tongue of bone beside the mandibular foramen. The sphenomandibular ligament attaches to it: a landmark for the inferior alveolar nerve block.', ['lingula of mandible', 'lingula of the mandible'], 'l'],
            ['Mandibular foramen', 1084, 377, 'The inferior alveolar nerve and vessels enter the mandibular canal here.', ['inferior dental foramen']],
            ['Mylohyoid groove', 862, 619, 'Runs down and forward from the mandibular foramen. Carries the nerve and vessels to mylohyoid.', []],
            ['Angle', 1088, 742, 'Medial pterygoid inserts on the rough inner surface here.', ['angle of mandible', 'mandibular angle', 'angle of the mandible', 'gonial angle']],
            ['Alveolar process', 394, 532, 'The part of the body that holds the tooth sockets.', ['alveolar part', 'alveolar bone', 'alveolar ridge', 'alveolar border', 'alveolar part of mandible']],
            ['Sublingual fossa', 260, 696, 'A shallow hollow above the front of the mylohyoid line, for the sublingual gland.', ['sublingual depression']],
            ['Genial tubercles', 180, 725, 'Small spikes beside the midline, also called the mental spines. Genioglossus arises from the upper and geniohyoid from the lower.', ['genial tubercle', 'mental spine', 'mental spines', 'superior and inferior mental spines']],
            ['Mylohyoid line', 566, 644, 'The ridge where the mylohyoid muscle arises. It separates the sublingual fossa above from the submandibular fossa below.', ['mylohyoid ridge', 'internal oblique line', 'internal oblique ridge'], 'l'],
            ['Submandibular fossa', 610, 721, 'The hollow below the mylohyoid line, for the submandibular gland.', ['submandibular depression', 'submaxillary fossa'], 'l']
          ]
        },
        {
          id: 'canal', name: 'Nerve path', img: 'mandible-medial', w: 1400, h: 905, alt: 'Half of the mandible seen from its inner side, with a dashed line drawn across it', source: `${SOBOTTA}, Fig. 93, with our own schematic line. Course described in Gray 1918`,
          schematic: 'Schematic: this path runs inside the bone and cannot be seen from the surface. The dashed line shows its usual course, not a measured one. It varies between people, so surgery relies on imaging.',
          hint: 'You are looking at the tongue side. The front end of the dashed line marks a spot on the other, outer surface.',
          line: 'M1084 377C1014 520 931 612 830 664C763 696 637 738 511 738C444 738 394 725 369 700',
          pins: [
            ['Mandibular foramen', 1084, 377, 'The way in. The inferior alveolar nerve and vessels enter here, on the inner side of the ramus.', ['inferior dental foramen']],
            ['Mandibular canal', 704, 713, 'Runs down and forward in the ramus, then forward in the body below the tooth roots. Carries the inferior alveolar nerve and vessels.', ['inferior alveolar canal', 'inferior dental canal', 'inferior alveolar nerve canal', 'mandibular nerve canal'], 'r'],
            ['Mental foramen', 369, 700, 'The way out, on the outer surface near the premolar roots. The mental nerve leaves here; the incisive branch continues forward in the bone.', []]
          ]
        }
      ]
    },
    {
      id: 'face', name: 'Maxilla & facial bones', about: 'The bones of the face and the openings you can find from the front.', thumb: '50% 42%',
      views: [
        {
          id: 'front', name: 'From the front', img: 'skull-front', w: 1200, h: 1807, alt: 'Skull seen from the front', source: `${SOBOTTA}, Fig. 37; labels checked against Fig. 38`,
          hint: 'The skull faces you, so its right side is on your left.',
          pins: [
            ['Frontal bone', 547, 379, 'Forms the forehead and the roof of each orbit.', ['frontal'], 'l'],
            ['Superior orbital fissure', 426, 755, 'Between the wings of the sphenoid. Carries nerves III, IV and VI, the branches of V1 and the superior ophthalmic vein.', ['sphenoidal fissure', 'sof']],
            ['Frontal process of maxilla', 544, 781, 'Rises between the nasal and lacrimal bones to meet the frontal bone.', ['frontal process', 'frontal process of the maxilla'], 'l'],
            ['Inferior orbital fissure', 358, 901, 'Between the greater wing and the maxilla. Carries the zygomatic nerve, infraorbital vessels and, along its edge, the infraorbital nerve.', ['iof']],
            ['Zygomatic bone', 150, 959, 'The cheekbone. It joins the maxilla, frontal, sphenoid and temporal bones.', ['zygoma', 'malar bone', 'cheek bone', 'cheekbone']],
            ['Anterior nasal spine', 599, 1135, 'A point of bone where the two maxillae meet below the nose. Used as a landmark in cephalometrics.', ['ans'], 'l'],
            ['Alveolar process of maxilla', 413, 1270, 'Holds the sockets of the upper teeth.', ['alveolar process', 'alveolar bone', 'alveolar process of the maxilla', 'maxillary alveolar process', 'alveolar ridge']],
            ['Nasal bone', 631, 748, 'The pair of nasal bones forms the bridge of the nose.', ['nasal', 'nasal bones'], 'r'],
            ['Infraorbital foramen', 817, 1034, 'Below the rim of the orbit. The infraorbital nerve, a branch of V2, leaves here to supply the lower eyelid, side of the nose and upper lip.', ['infra orbital foramen']],
            ['Inferior nasal concha', 676, 1053, 'A separate curled bone on the side wall of the nasal cavity.', ['inferior concha', 'inferior turbinate', 'inferior nasal turbinate', 'inferior turbinated bone']],
            ['Maxilla (anterior surface)', 772, 1141, 'The upper jaw. Most of the maxilla is hollowed by the maxillary sinus.', ['maxilla', 'body of maxilla', 'maxillary bone', 'anterior surface of maxilla']],
            ['Mental foramen', 795, 1630, 'On the front of the mandible below the premolars. The mental nerve leaves here.', []]
          ]
        }
      ]
    }
  ]
  const NEXT = [['Muscles of mastication', 'Masseter, temporalis and the pterygoids'], ['Cranial nerves', 'Course, foramina and supply'], ['Vessels of the head and neck', 'Branches of the external carotid and venous drainage']]
  const SOURCES = [
    ['Sobotta J, McMurrich JP. Atlas and Text-book of Human Anatomy, vol. 1. Philadelphia: Saunders; 1914.', 'Every drawing in the lab, and the labels used to place the pins. Out of copyright; scan from the Internet Archive.', 'https://archive.org/details/atlastextbookofh01sobouoft'],
    ['Gray H. Anatomy of the Human Body, 20th ed. Philadelphia: Lea & Febiger; 1918.', 'Second check on the mandible and skull base (Figs. 176, 177, 187, 190 and 193), and the course of the mandibular canal. Public domain.', 'https://archive.org/details/anatomyofhumanbo1918gray']
  ]
  for (const t of TOPICS) for (const v of t.views) {
    v.topic = t.id; v.key = `${t.id}/${v.id}`
    v.pins = v.pins.map(([name, x, y, note, also, side]) => ({ id: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, ''), name, x, y, note, also, side: side || (x < v.w / 2 ? 'l' : 'r') }))
    // Numbered down the left, then down the right, which is how the badges are laid out.
    v.pins.sort((a, b) => a.side.localeCompare(b.side) || a.y - b.y).forEach((p, i) => { p.n = i + 1 })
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
  const src = v => `anatomy/${v.img}.webp`
  const pinOf = id => view.pins.find(p => p.id === id)
  const press = (label, attrs, on) => `<button type="button" ${attrs} aria-pressed="${!!on}">${label}</button>`
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

  function landing() {
    $('anatomyhead').hidden = false
    $('anatomybody').innerHTML = `<div class="labcards">${TOPICS.map(t => {
      const s = t.views.map(v => score(v, answers(v))).reduce((a, b) => ({ total: a.total + b.total, done: a.done + b.done, right: a.right + b.right }))
      return `<button type="button" class="labcard" data-topic="${t.id}"><img src="${src(t.views[0])}" alt="" width="${t.views[0].w}" height="${t.views[0].h}" style="object-position:${t.thumb}"><span><b>${esc(t.name)}</b><em>${esc(t.about)}</em><small>${t.views.length === 1 ? '1 view' : t.views.length + ' views'} · ${s.total} markers${s.done ? ` · ${s.right} of ${s.total} correct` : ''}</small></span></button>`
    }).join('')}</div>
    <div class="sectionhead"><h2>Coming next</h2></div><ul class="labnext">${NEXT.map(([n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join('')}</ul>${sources()}`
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
      <img id="labimg" src="${src(view)}" alt="${esc(view.alt)}" draggable="false" style="left:${L.left}px;top:${L.top}px;width:${L.w}px;height:${L.h}px">
      <svg class="lablines" width="${L.width}" height="${L.height}" aria-hidden="true">
        ${view.line ? `<path class="canal" transform="translate(${L.left} ${L.top}) scale(${L.k})" d="${view.line}"/>` : ''}
        ${L.pins.map(p => `<g data-line="${p.id}"><path class="halo" d="M${p.bx} ${p.by}L${p.x} ${p.y}"/><path d="M${p.bx} ${p.by}L${p.x} ${p.y}"/><circle cx="${p.x}" cy="${p.y}" r="4.5"/></g>`).join('')}</svg>
      ${view.pins.map(p => { const q = at(p.id); return `<button type="button" class="pin" data-pin="${p.id}" style="left:${q.bx}px;top:${q.by}px"><i>${p.n}</i></button>${names ? `<span class="pinname ${q.side}" aria-hidden="true" style="top:${q.by}px">${esc(p.name)}</span>` : ''}` }).join('')}`
    const img = $('labimg'), box2 = $('labfig')
    img.onload = () => $('labload')?.remove()
    img.onerror = () => { box2.style.cssText = ''; box2.innerHTML = '<div class="err" role="alert">This picture did not load. Check your connection.<br><button type="button" class="outline" data-lab="reload">Try again</button></div>' }
    if (img.complete && img.naturalWidth) img.onload()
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
    return `<svg class="labclose" viewBox="${p.x - r * 1.9} ${p.y - r} ${r * 3.8} ${r * 2}" role="img" aria-label="Close-up of marker ${p.n}"><image href="${src(view)}" width="${view.w}" height="${view.h}"/>${view.line ? `<path class="canal" d="${view.line}"/>` : ''}<circle class="halo" cx="${p.x}" cy="${p.y}" r="${r * .17}"/><circle cx="${p.x}" cy="${p.y}" r="${r * .17}"/></svg>`
  }
  function panel() {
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
    TOPICS, SOURCES, NEXT, matches, options, score, layout,
    onPage(p) {
      shown = p === 'anatomy'
      if (!shown) return
      if (!bound) { bound = true; bind() }
      load()
      view ? open(view) : landing()
    },
    /** The page can be drawn before the account is known; switch to that account's progress once it is. */
    onSession() {
      if (owner === user()) return
      load()
      if (shown) landing()
    }
  }
})()
