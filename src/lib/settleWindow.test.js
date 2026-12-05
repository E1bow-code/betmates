import test from 'node:test'
import assert from 'node:assert/strict'
import { worthCheckingScores, FINISHED_AFTER_MS, LOOKBACK_MS } from './settleWindow.js'

const NOW = Date.parse('2026-12-05T18:00:00Z')
const ago = (ms) => new Date(NOW - ms).toISOString()
const H = 60 * 60 * 1000

test('a bet on a match that has not kicked off is not worth a scores lookup', () => {
  assert.equal(worthCheckingScores({ created_at: ago(5 * H), selections: [{ kickoff: new Date(NOW + 2 * H).toISOString() }] }, NOW), false)
})

test('a bet on a match that kicked off less than 3h ago is not yet worth it', () => {
  assert.equal(worthCheckingScores({ created_at: ago(5 * H), selections: [{ kickoff: ago(FINISHED_AFTER_MS - H) }] }, NOW), false)
})

test('once the match should be over, it is worth checking', () => {
  assert.equal(worthCheckingScores({ created_at: ago(8 * H), selections: [{ kickoff: ago(FINISHED_AFTER_MS + H) }] }, NOW), true)
})

test('a multi waits for its LAST game', () => {
  const entry = { created_at: ago(8 * H), selections: [{ kickoff: ago(10 * H) }, { kickoff: ago(1 * H) }] }
  assert.equal(worthCheckingScores(entry, NOW), false)
})

test('bets older than the scores lookback are skipped (they need manual settling)', () => {
  assert.equal(worthCheckingScores({ created_at: ago(LOOKBACK_MS + H), selections: [{ kickoff: ago(LOOKBACK_MS) }] }, NOW), false)
})

test('with no kickoff recorded it falls back to when the bet was logged', () => {
  assert.equal(worthCheckingScores({ created_at: ago(1 * H), selections: [{}] }, NOW), false)
  assert.equal(worthCheckingScores({ created_at: ago(5 * H), selections: [{}] }, NOW), true)
})

test('also reads the camelCase createdAt the client uses', () => {
  assert.equal(worthCheckingScores({ createdAt: ago(1 * H), selections: [{}] }, NOW), false)
  assert.equal(worthCheckingScores({ createdAt: ago(5 * H), selections: [{}] }, NOW), true)
})
