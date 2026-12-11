import { test } from 'node:test'
import assert from 'node:assert/strict'
import { betsNeedingResult, isProbablyOver, isPost, OVER_AFTER_LOGGED_MS } from './needsResult.js'

const NOW = Date.UTC(2026, 11, 12, 12, 0)
const ago = (h) => new Date(NOW - h * 3600e3).toISOString()
const bet = (over) => ({ id: 'b', status: 'open', createdAt: ago(1), selections: [{ event: 'A v B' }], ...over })

test('no kick-off known: asked about 12 hours after it was logged, not before', () => {
  assert.equal(isProbablyOver(bet({ createdAt: ago(11) }), NOW), false)
  assert.equal(isProbablyOver(bet({ createdAt: ago(13) }), NOW), true)
  assert.equal(OVER_AFTER_LOGGED_MS, 12 * 3600e3)
})

test('known kick-offs: over 3 hours after the LAST leg starts', () => {
  const sel = (h) => ({ event: 'x', kickoff: ago(h) })
  assert.equal(isProbablyOver(bet({ selections: [sel(5), sel(2)] }), NOW), false)
  assert.equal(isProbablyOver(bet({ selections: [sel(5), sel(4)] }), NOW), true)
})

test('only open bets, oldest first', () => {
  const list = [bet({ id: 'new', createdAt: ago(20) }), bet({ id: 'old', createdAt: ago(40) }), bet({ id: 'done', status: 'won', createdAt: ago(50) }), bet({ id: 'fresh', createdAt: ago(2) })]
  assert.deepEqual(betsNeedingResult(list, NOW).map((b) => b.id), ['old', 'new'])
  assert.deepEqual(betsNeedingResult(null, NOW), [])
})

test('posts and manual entries are told apart by visibility', () => {
  assert.equal(isPost({ visibility: 'group' }), true)
  assert.equal(isPost({}), false)
})
