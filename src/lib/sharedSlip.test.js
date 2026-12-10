import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveSharedSlip, takeSharedSlip, SHARE_MAX_AGE_MS } from './sharedSlip.js'

// Minimal in-memory CacheStorage - enough for open/put/match/delete.
function fakeCaches() {
  const stores = new Map()
  return {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const m = stores.get(name)
      return {
        put: async (k, v) => void m.set(k, v),
        match: async (k) => m.get(k)?.clone(),
        delete: async (k) => m.delete(k)
      }
    }
  }
}
const png = () => new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' })

test('a shared slip comes back once as an image file', async () => {
  const c = fakeCaches()
  assert.equal(await saveSharedSlip(png(), c, 1000), true)
  const f = await takeSharedSlip(c, 2000)
  assert.equal(f.type, 'image/png')
  assert.equal(f.size, 3)
  assert.equal(await takeSharedSlip(c, 2000), null)
})

test('a stale slip is discarded, not resurrected', async () => {
  const c = fakeCaches()
  await saveSharedSlip(png(), c, 1000)
  assert.equal(await takeSharedSlip(c, 1000 + SHARE_MAX_AGE_MS + 1), null)
  assert.equal(await takeSharedSlip(c, 1000), null)
})

test('non-images, empty files and a missing Cache API are ignored', async () => {
  const c = fakeCaches()
  assert.equal(await saveSharedSlip(new File([], 'e.png', { type: 'image/png' }), c), false)
  await saveSharedSlip(new File(['hi'], 'a.txt', { type: 'text/plain' }), c, 1000)
  assert.equal(await takeSharedSlip(c, 1500), null)
  assert.equal(await takeSharedSlip(undefined), null)
  assert.equal(await saveSharedSlip(png(), undefined), false)
})

import { saveSharedLink, takeSharedLink } from './sharedSlip.js'

test('a shared link comes back once, trimmed, and goes stale after an hour', async () => {
  const c = fakeCaches()
  assert.equal(await saveSharedLink('  Look https://www.bet365.com/share/abc  ', c, 1000), true)
  assert.equal(await takeSharedLink(c, 2000), 'Look https://www.bet365.com/share/abc')
  assert.equal(await takeSharedLink(c, 2000), null)
  await saveSharedLink('https://www.bet365.com/x', c, 1000)
  assert.equal(await takeSharedLink(c, 1000 + SHARE_MAX_AGE_MS + 1), null)
})

test('empty text and a missing Cache API are ignored; huge text is capped', async () => {
  const c = fakeCaches()
  assert.equal(await saveSharedLink('   ', c), false)
  assert.equal(await saveSharedLink('x', undefined), false)
  assert.equal(await takeSharedLink(undefined), null)
  await saveSharedLink('a'.repeat(5000), c, 1)
  assert.equal((await takeSharedLink(c, 2)).length, 2000)
})
