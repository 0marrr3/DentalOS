// What ships to every visitor.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

const read = (f: string) => readFileSync(f, 'utf8')
const pages = ['public/index.html', 'public/founder.html'], own = readdirSync('public').filter(f => /\.(js|html|css|webmanifest)$/.test(f)).map(f => `public/${f}`)

test('pages run only scripts served by this site, with nothing inline, as the security policy requires', () => {
  for (const f of pages) {
    for (const [tag, attrs, body] of read(f).matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) { assert.match(attrs, /src="(?!https?:|\/\/)/, tag); assert.equal(body, '') }
    assert.doesNotMatch(read(f), /\son[a-z]+="/)
  }
  assert.match(read('netlify.toml'), /script-src 'self';/)
  const supabase = /url: "([^"]+)"/.exec(read('public/config.js'))![1]
  assert.ok(read('netlify.toml').includes(`connect-src 'self' ${supabase};`), 'the policy allows the configured Supabase project')
})
test('the served Supabase library is the one in package-lock.json', () => {
  assert.ok(read('public/vendor/supabase.js') === read('node_modules/@supabase/supabase-js/dist/umd/supabase.js'),
    'run: cp node_modules/@supabase/supabase-js/dist/umd/supabase.js public/vendor/ and raise the version in public/sw.js')
})
test('no secret key or Sandbox address reaches the browser, and the Plan page is connected to billing', () => {
  for (const f of own) assert.doesNotMatch(read(f), /sb_secret_|SQUARE_ACCESS_TOKEN|EAAA[\w-]{20}|sk-[\w-]{20}|eyJ[\w-]{20}|connect\.squareup|sandbox\.square/, f)
  assert.match(read('public/config.js'), /billing: true/)
  const live = /const LIVE = "([^"]+)"/.exec(read('supabase/functions/_shared/http.ts'))![1]
  assert.ok(read('public/billing.js').includes(`const LIVE = '${live}'`), 'the Plan page and the server agree on which site sells')
})
test('the service worker lists files that exist and covers every script and stylesheet the app loads', () => {
  const listed = [...read('public/sw.js').matchAll(/^ {2}'\.\/(.+)'/gm)].map(m => m[1])
  for (const f of listed) read(`public/${f}`)
  for (const [, f] of read('public/index.html').matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)) assert.ok(listed.includes(f), f)
})
test('students see Physiology and Anatomy, never the saved course codes', () => {
  const html = read('public/index.html'), js = read('public/study.js')
  assert.match(html, /data-v="DSA">Physiology</); assert.match(html, /data-v="DSB">Anatomy</)
  assert.doesNotMatch(html.replace(/data-v="DS[AB]"/g, ''), /\bDS[AB]\b/)
  assert.match(js, /COURSE = \{ DSA: 'Physiology', DSB: 'Anatomy' \}/)
  assert.doesNotMatch(js, /DS[AB] notes|badge\(\w+\.course\)|\$\{\w+\.course\}/)
})
