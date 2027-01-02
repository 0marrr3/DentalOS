// Anatomy Lab: which marker has which name, how answers are marked, and how students get there.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { TOPICS as CONTENT } from '../../netlify/lab/anatomy.ts'

const read = (f: string) => readFileSync(f, 'utf8')
const win: any = {}
new Function('window', read('public/anatomy.js'))(win)
win.Anatomy.start(JSON.parse(JSON.stringify({ topics: CONTENT }))) // as it arrives from /api/lab/anatomy
const { TOPICS, NEXT, SOURCES, matches, options, score, layout } = win.Anatomy
const views: any[] = TOPICS.flatMap((t: any) => t.views), view = (key: string) => views.find(v => v.key === key), pin = (key: string, name: string) => {
  const p = view(key).pins.find((p: any) => p.name === name); assert.ok(p, `${name} on ${key}`); return p
}

test('every required structure is on a view where it can be seen', () => {
  const on: Record<string, string[]> = {
    'skull/inferior': ['Foramen magnum', 'Foramen ovale', 'Foramen spinosum', 'Carotid canal', 'Hypoglossal canal'],
    'skull/superior': ['Foramen magnum', 'Foramen ovale', 'Foramen spinosum', 'Foramen rotundum', 'Optic canal', 'Jugular foramen', 'Internal acoustic meatus'],
    'skull/orbit': ['Superior orbital fissure'],
    'mandible/lateral': ['Mental foramen', 'Mandibular notch', 'Coronoid process', 'Head of mandible (condyle)', 'Ramus', 'Body', 'Angle', 'Alveolar process'],
    'mandible/medial': ['Mandibular foramen', 'Mylohyoid line', 'Genial tubercles', 'Condylar process'],
    'mandible/canal': ['Mandibular canal'],
    'muscles/outer': ['Masseter', 'Buccinator'],
    'muscles/middle': ['Temporalis'],
    'muscles/deep': ['Lateral pterygoid', 'Medial pterygoid'],
    'muscles/inner': ['Medial pterygoid', 'Mylohyoid', 'Genioglossus', 'Geniohyoid'],
    'muscles/face': ['Orbicularis oris', 'Zygomaticus major', 'Platysma'],
    'muscles/neck': ['Digastric (anterior belly)', 'Digastric (posterior belly)', 'Stylohyoid', 'Sternocleidomastoid'],
    'arteries/deep': ['Maxillary artery', 'Inferior alveolar artery', 'Posterior superior alveolar artery', 'Facial artery'],
    'arteries/neck': ['Common carotid artery', 'External carotid artery', 'Internal carotid artery', 'Superior thyroid artery'],
    'arteries/surface': ['Superficial temporal artery', 'Angular artery'],
    'veins/surface': ['Retromandibular vein', 'Facial vein'],
    'veins/deep': ['Pterygoid venous plexus', 'Maxillary vein'],
    'veins/neck': ['Internal jugular vein', 'External jugular vein', 'Anterior jugular vein']
  }
  for (const [key, names] of Object.entries(on)) for (const name of names) pin(key, name)
  const not = (key: string, name: string) => assert.ok(!view(key).pins.some((p: any) => p.name === name), `${name} cannot be seen on ${key}`)
  not('skull/inferior', 'Foramen rotundum'); not('skull/inferior', 'Internal acoustic meatus'); not('mandible/lateral', 'Mandibular foramen'); not('mandible/lateral', 'Genial tubercles'); not('mandible/medial', 'Mental foramen'); not('mandible/medial', 'Mandibular canal')
  assert.match(view('mandible/canal').schematic, /^Schematic/)
})
test('markers are numbered once each, named once each, inside the plate and have a note', () => {
  for (const v of views) {
    assert.deepEqual(v.pins.map((p: any) => p.n), v.pins.map((_: any, i: number) => i + 1), v.key)
    assert.equal(new Set(v.pins.map((p: any) => p.id)).size, v.pins.length, v.key)
    for (const p of v.pins) { assert.ok(p.x > 0 && p.x < v.w && p.y > 0 && p.y < v.h, `${v.key} ${p.name}`); assert.ok(p.note.length > 15) }
    assert.ok(existsSync(`netlify/lab/plates/${v.img}.webp`), v.img); assert.match(v.source, /Sobotta/)
    // Text shown or read out in Practice must not name anything on the plate.
    for (const p of v.pins) for (const text of [v.alt, v.hint, v.schematic || '']) assert.ok(!text.toLowerCase().includes(p.name.toLowerCase()), `${v.key} gives away ${p.name}`)
  }
})
test('markers keep their anatomical relations to each other', () => {
  const at = (key: string) => (name: string) => pin(key, name), mid = (key: string, name: string) => Math.abs(pin(key, name).x - view(key).w / 2)
  const sup = at('skull/superior'), inf = at('skull/inferior'), med = at('mandible/medial'), lat = at('mandible/lateral')
  const order = (...ys: any[]) => ys.forEach((p, i) => i && assert.ok(ys[i - 1].y < p.y, `${ys[i - 1].name} is in front of ${p.name}`))
  order(sup('Cribriform plate'), sup('Optic canal'), sup('Foramen rotundum'), sup('Foramen ovale'), sup('Foramen spinosum'), sup('Internal acoustic meatus'), sup('Jugular foramen'), sup('Foramen magnum'))
  order(inf('Incisive foramen'), inf('Foramen ovale'), inf('Foramen spinosum'), inf('Carotid canal'), inf('Jugular fossa'), inf('Foramen magnum'))
  for (const key of ['skull/superior', 'skull/inferior']) assert.ok(mid(key, 'Foramen spinosum') > mid(key, 'Foramen ovale'), 'spinosum is lateral to ovale')
  assert.ok(lat('Coronoid process').x < lat('Mandibular notch').x && lat('Mandibular notch').x < lat('Head of mandible (condyle)').x)
  assert.ok(med('Sublingual fossa').x < med('Mylohyoid line').x && med('Submandibular fossa').y > med('Mylohyoid line').y)
  assert.ok(med('Lingula').x < med('Mandibular foramen').x, 'the lingula is on the front edge of the foramen')
  // The head faces left in the muscle plates and right in the deep and surface vessel plates.
  const deep = at('muscles/deep'), neck = at('muscles/neck'), art = at('arteries/deep'), low = at('arteries/neck'), vein = at('veins/deep')
  order(deep('Temporalis'), deep('Lateral pterygoid'), deep('Medial pterygoid')); order(neck('Mylohyoid'), neck('Hyoid bone'), neck('Thyrohyoid'), neck('Sternohyoid'))
  order(art('Superficial temporal artery'), art('Maxillary artery'), art('External carotid artery')); assert.ok(art('Posterior deep temporal artery').x < art('Anterior deep temporal artery').x)
  order(low('External carotid artery'), low('Common carotid artery'), low('Subclavian artery')); assert.ok(low('External carotid artery').x < low('Internal carotid artery').x, 'the external carotid is in front')
  order(vein('Superficial temporal vein'), vein('Maxillary vein'), vein('Retromandibular vein')); assert.ok(pin('veins/surface', 'Facial vein').x < pin('arteries/surface', 'Facial artery').x, 'the vein is behind the artery')
  // The drawn canal starts at the mandibular foramen and ends at the mental foramen.
  const line = view('mandible/canal').line.match(/\d+/g).map(Number), ends = at('mandible/canal')
  assert.deepEqual(line.slice(0, 2), [ends('Mandibular foramen').x, ends('Mandibular foramen').y]); assert.deepEqual(line.slice(-2), [ends('Mental foramen').x, ends('Mental foramen').y])
})
test('each name marks its own marker right and every other marker on the view wrong', () => {
  for (const v of views) for (const p of v.pins) {
    for (const said of [p.name, ...p.also]) assert.ok(matches(v, p, said), `${said} for ${p.name}`)
    for (const other of v.pins) if (other !== p) assert.ok(!matches(v, p, other.name), `${v.key}: ${other.name} must not pass for ${p.name}`)
  }
})
test('typed answers allow capitals, synonyms and a small slip, but not a different structure', () => {
  const v = view('skull/superior'), ok = (name: string, said: string) => matches(v, pin(v.key, name), said)
  assert.ok(ok('Foramen ovale', '  the FORAMEN  Ovale. ')); assert.ok(ok('Foramen spinosum', 'foramen spinosom')); assert.ok(ok('Internal acoustic meatus', 'Internal auditory meatus'))
  for (const [name, said] of [['Foramen ovale', ''], ['Foramen ovale', 'foramen'], ['Foramen ovale', 'foramen rotundum'], ['Optic canal', 'carotid canal'], ['Foramen ovale', '<b>']]) assert.ok(!ok(name, said), `${said} for ${name}`)
  const on = (key: string, name: string, said: string) => matches(view(key), pin(key, name), said)
  assert.ok(on('arteries/deep', 'Maxillary artery', 'internal maxillary artery')); assert.ok(on('veins/neck', 'Internal jugular vein', 'IJV')); assert.ok(on('muscles/neck', 'Digastric (anterior belly)', 'anterior belly of the digastric'))
  for (const [key, name, said] of [['veins/neck', 'Internal jugular vein', 'external jugular vein'], ['muscles/face', 'Zygomaticus minor', 'zygomaticus major'], ['muscles/deep', 'Lateral pterygoid', 'medial pterygoid'], ['muscles/neck', 'Digastric (anterior belly)', 'digastric']]) assert.ok(!on(key, name, said), `${said} for ${name}`)
  const orbit = view('skull/orbit')
  assert.ok(!matches(orbit, pin('skull/orbit', 'Superior orbital fissure'), 'inferior orbital fissure'))
  assert.ok(!matches(view('mandible/medial'), pin('mandible/medial', 'Mylohyoid line'), 'mylohyoid groove'))
})
test('each question offers four different names with exactly one fair answer, in a steady order', () => {
  for (const v of views) for (const p of v.pins) {
    const o = options(v, p)
    assert.equal(new Set(o).size, 4, `${v.key} ${p.name}`); assert.deepEqual(o, options(v, p))
    assert.deepEqual(o.filter((n: string) => matches(v, p, n)), [p.name])
  }
  const places = new Set(views.flatMap(v => v.pins.map((p: any) => options(v, p).indexOf(p.name)))); assert.equal(places.size, 4, 'the right answer is not always in the same place')
})
test('the score counts right, missed and unanswered markers', () => {
  const v = view('mandible/canal'), [a, b] = v.pins
  assert.deepEqual(score(v, {}), { total: 3, done: 0, right: 0, missed: 0, left: 3 })
  assert.deepEqual(score(v, { [a.id]: { ok: true }, [b.id]: { ok: false } }), { total: 3, done: 2, right: 1, missed: 1, left: 1 })
})
test('on a phone, badges are far enough apart to tap and stay off the plate', () => {
  for (const v of views) for (const width of [288, 356, 720]) {
    const L = layout(v, width, 50)
    for (const side of ['l', 'r']) {
      const ys = L.pins.filter((p: any) => p.side === side).map((p: any) => p.by)
      ys.forEach((y: number, i: number) => { assert.ok(y >= 23 && y <= L.height - 23, `${v.key} badge inside`); if (i) assert.ok(y - ys[i - 1] >= 46, `${v.key} at ${width}`) })
    }
    for (const p of L.pins) assert.ok(p.bx < L.left || p.bx > L.left + L.w)
  }
})
test('on the muscle and vessel views, no pointer line runs through another marker', () => {
  for (const v of views.filter(v => ['muscles', 'arteries', 'veins'].includes(v.topic))) for (const [width, margin] of [[336, 50], [620, 170], [660, 170]]) {
    const { pins } = layout(v, width, margin)
    for (const p of pins) for (const q of pins) if (p !== q) {
      const dx = p.bx - p.x, dy = p.by - p.y, u = Math.max(0, Math.min(1, ((q.x - p.x) * dx + (q.y - p.y) * dy) / (dx * dx + dy * dy)))
      assert.ok(Math.hypot(p.x + u * dx - q.x, p.y + u * dy - q.y) >= 4, `${v.key} at ${width}: ${p.id} crosses ${q.id}`)
    }
  }
})
test('the lab is reached from the menu, home and the Anatomy course, and opens on its own address', () => {
  const html = read('public/index.html'), app = read('public/app.js')
  assert.equal(html.match(/href="#anatomy"/g)!.length, 3); assert.match(html, /<a class="nav" href="#anatomy" data-page="anatomy">/)
  assert.match(html, /<section class="page" id="page-anatomy">/); assert.match(html, /data-page="learning" data-also="teeth anatomy"/)
  assert.match(app, /anatomy:'Anatomy Lab'/); assert.match(app, /window\.Anatomy\?\.onPage\(p\)/)
  assert.equal(app.match(/window\.Anatomy\?\.onSession\(\)/g)!.length, 2, 'progress follows the signed-in account')
  assert.match(read('public/study.js'), /\$\('anatomylink'\)\.hidden = st\.course === 'DSA'/)
  assert.deepEqual(TOPICS.map((t: any) => t.id), ['skull', 'mandible', 'face', 'muscles', 'arteries', 'veins']); assert.deepEqual(NEXT.map(([n]: string[]) => n), ['Cranial nerves']); for (const [, , url] of SOURCES) assert.match(url, /^https:\/\/archive\.org\/details\//)
  // Answers never leave the browser.
  assert.doesNotMatch(read('public/anatomy.js'), /supabase|fetch\(/i)
})
