import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CUPS, verifyCupLeg, computeCupBoard, pickPoints, MIN_SETTLED_FOR_BOARD } from './cup.js'

const cup = CUPS[0]
const NOW = Date.parse('2026-12-20T12:00:00Z')
const fx = (over = {}) => ({
  id: 'f1',
  homeTeam: 'Arsenal',
  awayTeam: 'Chelsea',
  kickoff: '2026-12-27T15:00:00Z',
  markets: [{ key: 'h2h', outcomes: [
    { name: 'Home', bestOdds: { decimal: 2.1 } },
    { name: 'Draw', bestOdds: { decimal: 3.4 } },
    { name: 'Away', bestOdds: { decimal: 3.6 } }
  ] }],
  ...over
})
const leg = (over = {}) => ({ event: 'Arsenal v Chelsea', market: '1X2', selection: 'Arsenal', eventId: 'f1', sport: 'football', odds: 99, ...over })

test('a good pick is scored at the FEED price, whatever odds were typed', () => {
  const r = verifyCupLeg(leg({ odds: 99 }), [fx()], cup, NOW)
  assert.equal(r.ok, true)
  assert.equal(r.entry.price, 2.1)
  assert.equal(r.entry.selection, 'Arsenal')
})

test('draw and away picks resolve', () => {
  assert.equal(verifyCupLeg(leg({ selection: 'Draw' }), [fx()], cup, NOW).entry.price, 3.4)
  assert.equal(verifyCupLeg(leg({ selection: 'Chelsea' }), [fx()], cup, NOW).entry.price, 3.6)
})

test('kickoff comes from the feed, so a faked later kickoff on the leg does not help', () => {
  const r = verifyCupLeg(leg({ kickoff: '2027-01-30T00:00:00Z' }), [fx({ kickoff: '2026-12-20T12:01:00Z' })], cup, NOW)
  assert.equal(r.ok, false)
  assert.match(r.reason, /already started|inside/)
})

test('a game that has started, or starts within the closing margin, is refused', () => {
  assert.equal(verifyCupLeg(leg(), [fx({ kickoff: '2026-12-20T11:00:00Z' })], cup, NOW).ok, false)
  assert.equal(verifyCupLeg(leg(), [fx({ kickoff: '2026-12-20T12:01:30Z' })], cup, NOW).ok, false)
})

test('games outside the cup dates do not count', () => {
  assert.equal(verifyCupLeg(leg(), [fx({ kickoff: '2026-12-24T15:00:00Z' })], cup, NOW).ok, false)
  assert.equal(verifyCupLeg(leg(), [fx({ kickoff: '2027-01-02T15:00:00Z' })], cup, NOW).ok, false)
})

test('a hand-typed or scanned match-result bet counts: "Match Result" and "Arsenal to win"', () => {
  const r = verifyCupLeg(leg({ market: 'Match Result', selection: 'Arsenal to win', eventId: null }), [fx()], cup, NOW)
  assert.equal(r.ok, true)
  assert.equal(r.entry.market, '1X2')
  assert.equal(r.entry.selection, 'Arsenal')
})

test('only 1X2 football picks count', () => {
  assert.equal(verifyCupLeg(leg({ market: 'Both Teams to Score' }), [fx()], cup, NOW).ok, false)
  assert.equal(verifyCupLeg(leg({ sport: 'ufc' }), [fx()], cup, NOW).ok, false)
})

test('a scanned slip with no feed id is matched on team names, either order', () => {
  const r = verifyCupLeg(leg({ eventId: null, event: 'Chelsea v Arsenal', selection: 'Arsenal' }), [fx()], cup, NOW)
  assert.equal(r.ok, true)
  assert.equal(r.entry.event, 'Arsenal v Chelsea')
})

test('an unknown or ambiguous game does not count', () => {
  assert.equal(verifyCupLeg(leg({ eventId: null, event: 'Spurs v Villa' }), [fx()], cup, NOW).ok, false)
  assert.equal(verifyCupLeg(leg({ eventId: null }), [fx(), fx({ id: 'f2' })], cup, NOW).ok, false)
})

test('points: win pays price-1, loss costs 1, void is 0', () => {
  assert.equal(pickPoints({ status: 'won', price: 2.1 }), 1.1)
  assert.equal(pickPoints({ status: 'lost', price: 2.1 }), -1)
  assert.equal(pickPoints({ status: 'void', price: 2.1 }), 0)
  assert.equal(pickPoints({ status: 'open', price: 2.1 }), 0)
})

test('the board ranks by ROI and puts unqualified players below qualified ones', () => {
  const mk = (userId, status, price) => ({ userId, status, price })
  const entries = []
  for (let i = 0; i < MIN_SETTLED_FOR_BOARD; i++) entries.push(mk('steady', i < 3 ? 'won' : 'lost', 2)) // 3 won of 5: +3-2 = +1 -> roi .2
  for (let i = 0; i < 2; i++) entries.push(mk('lucky', 'won', 9)) // huge ROI but only 2 settled
  const board = computeCupBoard(entries, { steady: 'Steady', lucky: 'Lucky' })
  assert.equal(board[0].userId, 'steady')
  assert.equal(board[0].qualified, true)
  assert.equal(board[1].qualified, false)
})
