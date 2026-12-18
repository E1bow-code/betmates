import test from 'node:test'
import assert from 'node:assert/strict'
import { isFixtureBacked, betStartsAt, isVerifiedResult, withoutHandMarked, handMarkedCount, markOptions, VOID_AFTER_MS } from './resultVerification.js'

const NOW = new Date('2026-12-20T12:00:00Z').getTime()
const hoursAgo = (h) => new Date(NOW - h * 3600 * 1000).toISOString()
const picked = (kickoffHoursAgo, extra = {}) => ({ status: 'open', createdAt: hoursAgo(kickoffHoursAgo + 2), selections: [{ event: 'A v B', eventId: 'e1', kickoff: hoursAgo(kickoffHoursAgo) }], ...extra })
const typed = (extra = {}) => ({ status: 'open', createdAt: hoursAgo(5), selections: [{ event: 'A v B' }], ...extra })

test('a bet is "picked from the list" when any leg carries a match id', () => {
  assert.equal(isFixtureBacked(picked(1)), true)
  assert.equal(isFixtureBacked(typed()), false)
  assert.equal(isFixtureBacked({ selections: [{ event: 'x' }, { event: 'y', eventId: 'e9' }] }), true)
  assert.equal(isFixtureBacked({ selections: [] }), false)
  assert.equal(isFixtureBacked(undefined), false)
})

test('a bet starts at its earliest kick-off, or 10 minutes after it was logged', () => {
  assert.equal(betStartsAt({ selections: [{ kickoff: hoursAgo(1) }, { kickoff: hoursAgo(5) }] }), NOW - 5 * 3600 * 1000)
  assert.equal(betStartsAt({ createdAt: hoursAgo(3), selections: [{ event: 'x' }] }), NOW - 3 * 3600 * 1000 + 10 * 60 * 1000)
  assert.equal(betStartsAt({ selections: [{ kickoff: 'not a date' }] }), null)
})

test('the boards count automatic and legacy results, not ones the poster marked', () => {
  assert.equal(isVerifiedResult({ status: 'won', settledBy: 'auto' }), true)
  assert.equal(isVerifiedResult({ status: 'won', settledBy: 'legacy' }), true)
  assert.equal(isVerifiedResult({ status: 'won' }), true) // an old local row with no stamp
  assert.equal(isVerifiedResult({ status: 'won', settledBy: 'author' }), false)
  assert.equal(isVerifiedResult({ status: 'open' }), false)
  const posts = [{ status: 'won', settledBy: 'auto' }, { status: 'lost', settledBy: 'author' }, { status: 'open' }, { status: 'won', settledBy: 'author' }]
  assert.equal(withoutHandMarked(posts).length, 2)
  assert.equal(handMarkedCount(posts), 2)
  assert.deepEqual(withoutHandMarked(undefined), [])
})

test('what the poster can do about an open bet (mirrors the database rule)', () => {
  assert.equal(markOptions(typed(), NOW).kind, 'any')
  assert.equal(markOptions(picked(1), NOW).kind, 'system') // an hour after kick-off: the system will settle it
  assert.equal(markOptions(picked(-5), NOW).kind, 'system') // not even kicked off
  assert.equal(markOptions(picked(71), NOW).kind, 'system')
  assert.equal(markOptions(picked(72), NOW).kind, 'void-only') // 72h on, nothing found: they can void it
  assert.equal(markOptions(picked(80), NOW).kind, 'void-only')
  assert.equal(markOptions(picked(1, { status: 'won' }), NOW).kind, 'none')
  assert.equal(markOptions(undefined, NOW).kind, 'none')
  assert.equal(VOID_AFTER_MS, 72 * 3600 * 1000)
})
