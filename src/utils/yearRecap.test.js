import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeYearRecap, recapYear, MIN_SETTLED_FOR_RECAP } from './yearRecap.js'

const bet = (status, settled, over = {}) => ({
  status,
  stake: 10,
  potentialReturn: 25,
  sport: 'football',
  createdAt: settled,
  settledAt: settled,
  selections: [{ event: 'A v B', odds: 2.5 }],
  ...over
})

test('the card is offered in December (this year) and January (last year) only', () => {
  assert.equal(recapYear(new Date(2026, 11, 5)), 2026)
  assert.equal(recapYear(new Date(2027, 0, 20)), 2026)
  assert.equal(recapYear(new Date(2026, 5, 1)), null)
})

test('too few settled bets: no recap rather than a thin one', () => {
  assert.equal(computeYearRecap([bet('won', '2026-03-01T12:00:00Z'), bet('lost', '2026-03-02T12:00:00Z')], 2026), null)
  assert.equal(MIN_SETTLED_FOR_RECAP, 3)
})

test('headline numbers: profit, win rate, best win, longest odds, streak, best month, favourite sport', () => {
  const entries = [
    bet('won', '2026-03-01T12:00:00Z'), // +15
    bet('won', '2026-03-02T12:00:00Z', { selections: [{ event: 'Big Acca', odds: 12 }], potentialReturn: 120 }), // +110, 12.0
    bet('lost', '2026-03-03T12:00:00Z'), // -10
    bet('won', '2026-06-01T12:00:00Z', { sport: 'ufc' }), // +15
    bet('won', '2025-12-30T12:00:00Z') // last year: ignored
  ]
  const r = computeYearRecap(entries, 2026)
  assert.equal(r.settledCount, 4)
  assert.equal(r.profit, 130)
  assert.equal(r.winRate, 75)
  assert.equal(r.bestWin.profit, 110)
  assert.equal(r.bestWin.event, 'Big Acca')
  assert.equal(r.longestOdds.odds, 12)
  assert.equal(r.longestStreak, 2)
  assert.equal(r.bestMonth.month, 'March')
  assert.equal(r.favouriteSport, 'Football')
  assert.equal(r.roi, 325) // 130 on £40 staked
})

test('free bets: a free loss costs nothing and is not "staked"', () => {
  const free = (status, d) => bet(status, d, { selections: [{ event: 'F', odds: 2.5, freeBet: true }] })
  const r = computeYearRecap([bet('won', '2026-01-10T12:00:00Z'), free('lost', '2026-01-11T12:00:00Z'), bet('lost', '2026-01-12T12:00:00Z')], 2026)
  assert.equal(r.profit, 5) // +15, 0, -10
  assert.equal(r.staked, 20)
})
