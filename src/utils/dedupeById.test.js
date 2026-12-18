import test from 'node:test'
import assert from 'node:assert/strict'
import { dedupeById } from './dedupeById.js'

test('a bet seen in two feeds is listed once, keeping order', () => {
  const out = dedupeById([{ id: 'posted-1', n: 'a' }, { id: 'posted-2' }, { id: 'posted-1', n: 'b' }, { id: 'reacted-9' }])
  assert.deepEqual(out.map((x) => x.id), ['posted-1', 'posted-2', 'reacted-9'])
  assert.equal(out[0].n, 'a')
  assert.deepEqual(dedupeById([]), [])
})
