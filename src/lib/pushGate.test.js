import test from 'node:test'
import assert from 'node:assert/strict'
import { withoutPaused } from '../../netlify/functions/_pushGate.js'

const future = new Date(Date.now() + 3600_000).toISOString()
const past = new Date(Date.now() - 3600_000).toISOString()
const fakeDb = (rows, error = null) => ({
  from: () => ({ select: () => ({ in: async () => ({ data: error ? null : rows, error }) }) })
})
const subs = [
  { user_id: 'a', endpoint: 'ea' },
  { user_id: 'b', endpoint: 'eb' },
  { user_id: 'b', endpoint: 'eb2' },
  { user_id: 'c', endpoint: 'ec' }
]

test('withoutPaused drops every device of a paused user and keeps the rest', async () => {
  const db = fakeDb([
    { id: 'a', notification_prefs: { pausedUntil: future } },
    { id: 'b', notification_prefs: { pausedUntil: past } }, // pause has ended
    { id: 'c', notification_prefs: {} }
  ])
  const kept = await withoutPaused(db, subs)
  assert.deepEqual(kept.map((s) => s.endpoint), ['eb', 'eb2', 'ec'])
})

test('withoutPaused fails open when prefs cannot be read, and tolerates empty input', async () => {
  assert.equal((await withoutPaused(fakeDb(null, { message: 'boom' }), subs)).length, 4)
  assert.deepEqual(await withoutPaused(fakeDb([]), []), [])
  assert.deepEqual(await withoutPaused(fakeDb([]), null), [])
})
