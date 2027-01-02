// The logbook's own field mapping (from public/app.js), written to and read from the real table.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { A, B, createDatabase } from './support/database.ts'

test('a logbook entry survives the trip to the live table layout and back', async () => {
  const app = readFileSync('public/app.js', 'utf8'), line = (name: string) => app.split('\n').find(l => l.startsWith(`const ${name}=`))!
  const { toRow, fromRow } = new Function('currentUser', `${line('toRow')}\n${line('fromRow')}\nreturn { toRow, fromRow }`)({ id: A })
  const entry = { id: crypto.randomUUID(), title: 'Oral exam', date: '2026-12-31', duration: 1.5, category: 'Observation', setting: 'Clinic', activity: 'Watched', skills: 'Probing, charting', reflection: 'Learned a lot', goals: 'Practise', createdAt: '2026-12-31T01:00:00.000Z', updatedAt: '2026-12-31T02:00:00.000Z' }
  const { as } = await createDatabase(), row = toRow(entry), keys = Object.keys(row).join(',')
  await as(A, `insert into clinical_entries(${keys}) select ${keys} from jsonb_populate_record(null::clinical_entries,$1::jsonb)`, [JSON.stringify(row)])
  const [{ r }] = await as(A, 'select to_jsonb(c) r from clinical_entries c')
  const back = fromRow(r)
  for (const k of ['id', 'title', 'date', 'duration', 'category', 'setting', 'activity', 'skills', 'reflection', 'goals'] as const) assert.equal(back[k], entry[k], k)
  assert.equal((await as(B, 'select * from clinical_entries')).length, 0)
})
