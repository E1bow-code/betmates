import { test } from 'node:test'
import assert from 'node:assert/strict'
import { betsNeedingResult, isProbablyOver, isPost, OVER_AFTER_LOGGED_MS } from './needsResult.js'

const NOW = Date.UTC(2026, 11, 12, 12, 0)
const ago = (h) => new Date(NOW - h * 3600e3).toISOString()
const bet = (over) => ({ id: 'b', status: 'open', createdAt: ago(1), selections: [{ event: 'A v B' }], ...over })

test('no kick-off known: asked about only 36 hours after it was logged, once automatic settling has had its chances', () => {
  assert.equal(isProbablyOver(bet({ createdAt: ago(35) }), NOW), false)
  assert.equal(isProbablyOver(bet({ createdAt: ago(37) }), NOW), true)
  assert.equal(OVER_AFTER_LOGGED_MS, 36 * 3600e3)
})

test('known kick-offs: over 24 hours after the LAST leg starts', () => {
  const sel = (h) => ({ event: 'x', kickoff: ago(h) })
  assert.equal(isProbablyOver(bet({ selections: [sel(30), sel(20)] }), NOW), false)
  assert.equal(isProbablyOver(bet({ selections: [sel(30), sel(26)] }), NOW), true)
})

test('only open bets, oldest first', () => {
  const list = [bet({ id: 'new', createdAt: ago(40) }), bet({ id: 'old', createdAt: ago(60) }), bet({ id: 'done', status: 'won', createdAt: ago(70) }), bet({ id: 'fresh', createdAt: ago(2) })]
  assert.deepEqual(betsNeedingResult(list, NOW).map((b) => b.id), ['old', 'new'])
  assert.deepEqual(betsNeedingResult(null, NOW), [])
})

test('posts and manual entries are told apart by visibility', () => {
  assert.equal(isPost({ visibility: 'group' }), true)
  assert.equal(isPost({}), false)
})
