// Runs the real migrations in an in-process Postgres and checks the security rules there.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { A, B, createDatabase, type TestDatabase } from './support/database.ts'

let db: TestDatabase['db'], as: TestDatabase['as'], setPlan: TestDatabase['setPlan']
before(async () => { ({ db, as, setPlan } = await createDatabase()) })

test('notes: owner can create, edit and delete; another user cannot see or touch them', async () => {
  const [n] = await as(A, `insert into study_notes(course,title,content) values('DSA','Saliva','private') returning id, user_id`)
  assert.equal(n.user_id, A)
  assert.equal((await as(B, 'select * from study_notes')).length, 0)
  assert.equal((await as(B, `update study_notes set content='hacked' where id=$1 returning id`, [n.id])).length, 0)
  assert.equal((await as(B, 'delete from study_notes where id=$1 returning id', [n.id])).length, 0)
  await assert.rejects(as(B, `insert into study_notes(user_id,course,title) values($1,'DSA','forged')`, [A]), /row-level security/)
  await assert.rejects(as(A, `update study_notes set user_id=$1 where id=$2`, [B, n.id]), /row-level security/)
  await assert.rejects(as(null, 'select * from study_notes'), /permission denied/)
  const [e] = await as(A, `update study_notes set content='edited' where id=$1 returning content`, [n.id])
  assert.equal(e.content, 'edited')
  assert.equal((await as(A, 'delete from study_notes where id=$1 returning id', [n.id])).length, 1)
})

test('sources, chunks and files are isolated, including attaching to another user\'s source', async () => {
  const [s] = await as(A, `insert into study_sources(course,title,kind,status) values('DSB','Palate','paste','ready') returning id`)
  await as(A, `insert into study_source_chunks(source_id,seq,label,content) values($1,0,'Part 1','secret')`, [s.id])
  assert.equal((await as(B, 'select * from study_sources')).length, 0)
  assert.equal((await as(B, 'select * from study_source_chunks')).length, 0)
  await assert.rejects(as(B, `insert into study_source_chunks(source_id,seq,label,content) values($1,1,'x','y')`, [s.id]), /foreign key/)
  await assert.rejects(as(B, `insert into study_sources(course,title,kind,status,storage_path) values('DSA','t','pdf','ready',$1)`, [`${A}/f.pdf`]), /check constraint/)
  await as(A, `insert into storage.objects(bucket_id,name) values('study-materials',$1)`, [`${A}/f.pdf`])
  assert.equal((await as(B, 'select * from storage.objects')).length, 0)
  assert.equal((await as(A, 'select * from storage.objects')).length, 1)
  await assert.rejects(as(B, `insert into storage.objects(bucket_id,name) values('study-materials',$1)`, [`${A}/g.pdf`]), /row-level security/)
})

test('flashcards: deck saves atomically, persists, reviews reschedule, others are locked out', async () => {
  const save = `select save_flashcard_deck($1::jsonb,$2::jsonb) id`
  const deck = JSON.stringify({ course: 'DSA', title: 'Saliva' })
  await assert.rejects(as(A, save, [deck, JSON.stringify([{ front: 'ok', back: 'ok' }, { front: '', back: 'x' }])]))
  assert.equal((await as(A, 'select * from flashcard_decks')).length, 0, 'no half-saved deck')
  await assert.rejects(as(A, save, [deck, '[]']))
  const [d] = await as(A, save, [deck, JSON.stringify([{ front: 'Q1', back: 'A1', basis: 'source', source_ref: 'L1, Page 2' }, { front: 'Q2', back: 'A2' }])])
  const cards = await as(A, 'select * from flashcards where deck_id=$1 order by position', [d.id])
  assert.deepEqual(cards.map(c => c.front), ['Q1', 'Q2'])
  assert.equal(cards[0].source_ref, 'L1, Page 2')
  const review = async (r: string) => (await as(A, 'select review_flashcard($1,$2) r', [cards[0].id, r]))[0].r
  assert.equal((await review('good')).interval_days, 1)
  assert.equal((await review('good')).interval_days, 3)
  assert.equal(Number((await review('good')).interval_days), 7.5)
  const again = await review('again')
  assert.equal(again.reps, 0); assert.equal(again.lapses, 1)
  assert.equal((await as(A, 'select * from flashcard_reviews')).length, 4)
  assert.equal((await as(A, 'select * from flashcards where due_at <= now()')).length, 1, 'only the unreviewed card is due')
  await assert.rejects(as(B, 'select review_flashcard($1,$2)', [cards[1].id, 'good']), /Card not found/)
  await assert.rejects(as(B, `insert into flashcards(deck_id,front,back) values($1,'x','y')`, [d.id]), /foreign key/)
  assert.equal((await as(B, 'select * from flashcards')).length, 0)
})

test('premium: only ACTIVE plus verified payment unlocks AI', async () => {
  const consume = async (u: string) => (await as(u, `select consume_ai_usage('notes') r`))[0].r
  assert.equal((await consume(A)).reason, 'premium_required')
  for (const [s, v] of [['PENDING', false], ['PENDING', true], ['ACTIVE', false], ['PAUSED', true], ['CANCELED', true], ['DEACTIVATED', true], ['FAILED', true]] as const) {
    await setPlan(A, s, v)
    assert.equal((await consume(A)).reason, 'premium_required', `${s}/${v}`)
  }
  await setPlan(A, 'ACTIVE', true)
  assert.equal((await consume(A)).allowed, true)
  assert.equal((await consume(B)).reason, 'premium_required', "A's plan does not unlock B")
  await assert.rejects(as(B, `insert into billing_subscriptions(user_id,account_email,plan_name,square_plan_variation_id,status,initial_payment_verified) values($1,'b','monthly','v','ACTIVE',true)`, [B]), /permission denied/)
  await assert.rejects(as(A, `update billing_subscriptions set status='ACTIVE'`), /permission denied/)
})

test('usage limits: enforced, not writable by users, refunds capped', async () => {
  await db.query('delete from ai_usage'); await setPlan(A, 'ACTIVE', true)
  const ids: string[] = []
  for (let i = 0; i < 20; i++) ids.push((await as(A, `select consume_ai_usage('assistant') r`))[0].r.usage_id)
  assert.equal((await as(A, `select consume_ai_usage('assistant') r`))[0].r.reason, 'daily_limit')
  await assert.rejects(as(A, 'delete from ai_usage'), /permission denied/)
  assert.equal((await as(B, 'select release_ai_usage($1) r', [ids[0]]))[0].r, false)
  const released = []
  for (const id of ids.slice(0, 7)) released.push((await as(A, 'select release_ai_usage($1) r', [id]))[0].r)
  assert.equal(released.filter(Boolean).length, 5)
  await db.query(`update ai_usage set created_at = now() - interval '2 days'`)
  await db.query(`insert into ai_usage(user_id,kind,created_at) select $1,'notes', now() - interval '3 days' from generate_series(1,200)`, [A])
  assert.equal((await as(A, `select consume_ai_usage('assistant') r`))[0].r.reason, 'monthly_limit')
})

test('the Square functions\' service role can record checkouts and webhook events', async () => {
  const r = await db.query<any>(`select has_table_privilege('service_role','billing_subscriptions','INSERT') i, has_table_privilege('service_role','billing_subscriptions','UPDATE') u,
    has_table_privilege('service_role','square_webhook_events','INSERT') e, has_table_privilege('service_role','square_webhook_events','DELETE') d`)
  assert.deepEqual(r.rows[0], { i: true, u: true, e: true, d: true })
})

test('quizzes and attempts: marked by the database, private, and not editable afterwards', async () => {
  const questions = JSON.stringify([{ type: 'mcq', answer_index: 2 }, { type: 'mcq', answer_index: 0 }, { type: 'short', answer: 'x' }])
  const [q] = await as(A, `insert into quizzes(course,title,difficulty,questions) values('DSA','Saliva','easy',$1::jsonb) returning id, question_count`, [questions])
  assert.equal(q.question_count, 3)
  const submit = async (uid: string, answers: unknown) => (await as(uid, 'select submit_quiz_attempt($1,$2::jsonb) r', [q.id, JSON.stringify(answers)]))[0].r
  const r = await submit(A, [{ choice: 2 }, { choice: 1 }, { text: 'mine', mark: 0.5 }])
  assert.equal(Number(r.score), 1.5); assert.equal(r.total, 3)
  const [a] = await as(A, 'select * from quiz_attempts'); assert.equal(a.answers[2].text, 'mine')
  await assert.rejects(submit(A, [{ choice: 2 }]), /Every question/); await assert.rejects(submit(A, [{}, {}, { mark: 50 }]), /Invalid mark/)
  await assert.rejects(submit(B, [{}, {}, {}]), /Quiz not found/)
  assert.equal((await as(B, 'select * from quizzes')).length + (await as(B, 'select * from quiz_attempts')).length, 0)
  await assert.rejects(as(B, `insert into quiz_attempts(quiz_id,answers,score,total) values($1,'[]',1,1)`, [q.id]), /foreign key/)
  await assert.rejects(as(A, 'update quiz_attempts set score=3'), /permission denied/)
  await assert.rejects(as(null, 'select * from quizzes'), /permission denied/)
  await as(A, 'delete from quizzes where id=$1', [q.id]); assert.equal((await as(A, 'select * from quiz_attempts')).length, 0)
})
