import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import handler, { config } from '../../netlify/edge-functions/join-preview.js'

// Exercises the real edge function with a fake Supabase (global fetch) and a fake
// "rest of the site" (context.next), since Netlify's edge runtime isn't available here.
const PAGE = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const WHATSAPP = 'WhatsApp/2.23.20.0 A'
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1'
const ctx = () => ({ next: async () => new Response(PAGE, { headers: { 'content-type': 'text/html', 'content-length': String(PAGE.length) } }) })
const req = (path, ua) => new Request(`https://slipmates.co.uk${path}`, { headers: { 'user-agent': ua } })

function withEnv(env, fetchImpl, fn) {
  const realFetch = globalThis.fetch
  globalThis.Netlify = { env: { get: (k) => env[k] } }
  globalThis.fetch = fetchImpl
  return Promise.resolve(fn()).finally(() => {
    globalThis.fetch = realFetch
    delete globalThis.Netlify
  })
}
const ENV = { VITE_SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc' }
const found = async (url) => {
  found.lastUrl = String(url)
  return new Response(JSON.stringify([{ name: 'Sunday League', member_count: 5 }]), { status: 200 })
}

test('serves the whole /join/* path', () => {
  assert.equal(config.path, '/join/*')
})

test('a link-preview crawler gets the group name in the tags', async () => {
  await withEnv(ENV, found, async () => {
    const res = await handler(req('/join/K3J9QZ', WHATSAPP), ctx())
    const html = await res.text()
    assert.match(html, /og:title" content="Join Sunday League on Slipmates"/)
    assert.match(html, /<meta name="slipmates-invite"/)
    assert.match(html, /5 mates are in\./)
    assert.match(html, /og:url" content="https:\/\/slipmates\.co\.uk\/join\/K3J9QZ"/)
    assert.equal(res.headers.get('content-length'), null)
    assert.match(found.lastUrl, /invite_code=ilike\.K3J9QZ/)
  })
})

test('a real visitor gets the group data for the sign-up page but keeps the generic social tags', async () => {
  await withEnv(ENV, found, async () => {
    const res = await handler(req('/join/K3J9QZ', PHONE), ctx())
    const html = await res.text()
    assert.match(html, /<meta name="slipmates-invite" content="[^"]*Sunday League[^"]*"/)
    assert.match(html, /og:title" content="Slipmates"/) // not rewritten - only crawlers see the group-specific preview
    assert.match(found.lastUrl, /invite_code=ilike\.K3J9QZ/)
  })
})

test('does nothing when keys are missing, the code is odd, or the group is unknown', async () => {
  await withEnv({}, found, async () => {
    assert.equal(await handler(req('/join/K3J9QZ', WHATSAPP), ctx()), undefined)
  })
  await withEnv(ENV, found, async () => {
    assert.equal(await handler(req('/join/a%25b', WHATSAPP), ctx()), undefined)
    assert.equal(await handler(req('/join/', WHATSAPP), ctx()), undefined)
  })
})

// The lookup worked and found no group: the page is served with a note saying so (never cached).
test('an unknown invite code marks the page as a dead link, uncached', async () => {
  await withEnv(ENV, async () => new Response('[]', { status: 200 }), async () => {
    const res = await handler(req('/join/NOPE12', PHONE), ctx())
    const html = await res.text()
    assert.match(html, /<meta name="slipmates-invite-missing" content="NOPE12"/)
    assert.doesNotMatch(html, /slipmates-invite"/)
    assert.equal(res.headers.get('cache-control'), 'no-store')
  })
})

test('any failure falls back to the normal page instead of breaking the link', async () => {
  await withEnv(ENV, async () => { throw new Error('network down') }, async () => {
    assert.equal(await handler(req('/join/K3J9QZ', WHATSAPP), ctx()), undefined)
  })
  await withEnv(ENV, async () => new Response('nope', { status: 500 }), async () => {
    assert.equal(await handler(req('/join/K3J9QZ', WHATSAPP), ctx()), undefined)
  })
})
