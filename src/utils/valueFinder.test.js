import test from 'node:test'
import assert from 'node:assert/strict'
import { findBoardValue } from './valueFinder.js'

const priced = (...prices) => prices.map(([bookmaker, decimal]) => ({ bookmaker, decimal }))

// A football fixture with an h2h market; `home`/`away` are [bookmaker, price] lists.
const fixture = (id, homeTeam, awayTeam, home, away) => ({
  id,
  homeTeam,
  awayTeam,
  markets: [{ key: 'h2h', outcomes: [{ name: 'Home', allOdds: home }, { name: 'Away', allOdds: away }].filter((o) => o.allOdds) }]
})

test('findBoardValue ranks edges richest-first and picks the bookie offering the best price', () => {
  const items = [
    // Home edge ~13% (2.6 vs avg 2.3), best at bookie D
    fixture('f1', 'Arsenal', 'Chelsea', priced(['A', 2.0], ['B', 2.2], ['C', 2.4], ['D', 2.6]), null),
    // Home edge ~25% (5.5 vs avg 4.4) - should top the list
    fixture('f2', 'Spurs', 'City', priced(['A', 4.0], ['B', 4.0], ['C', 4.1], ['D', 5.5]), null)
  ]
  const value = findBoardValue(items, 'football')
  assert.equal(value[0].matchup, 'Spurs v City')
  assert.equal(value[0].selection, 'Spurs') // Home resolves to the home team name
  assert.equal(value[0].best, 5.5)
  assert.equal(value[0].bookmaker, 'D')
  assert.ok(value[0].pct > value[1].pct) // strictly ranked by edge
})

test('findBoardValue ignores longshots: a 15.00 outsider is not "value"', () => {
  const items = [fixture('f1', 'Man City', 'Hull', null, priced(['A', 9.0], ['B', 9.5], ['C', 10.0], ['D', 15.0]))]
  assert.deepEqual(findBoardValue(items, 'football'), [])
})

test('findBoardValue leaves betting exchanges out of the comparison', () => {
  // Without the exchange only three bookmakers remain, and the exchange's
  // inflated price must never be the "best".
  const items = [fixture('f1', 'A', 'B', priced(['Bet365', 2.0], ['Paddy', 2.0], ['Hills', 2.0], ['Betfair', 2.9]), null)]
  assert.deepEqual(findBoardValue(items, 'football'), [])

  const withFourBookies = [
    fixture('f2', 'A', 'B', priced(['Bet365', 2.0], ['Paddy', 2.0], ['Hills', 2.0], ['Coral', 2.4], ['Smarkets', 2.9]), null)
  ]
  const value = findBoardValue(withFourBookies, 'football')
  assert.equal(value[0].best, 2.4)
  assert.equal(value[0].bookmaker, 'Coral')
})

test('findBoardValue skips fixtures with no h2h market entirely', () => {
  const items = [{ id: 'f3', homeTeam: 'X', awayTeam: 'Y', markets: [{ key: 'totals', outcomes: [] }] }]
  assert.deepEqual(findBoardValue(items, 'football'), [])
})

test('findBoardValue honours the limit', () => {
  const items = [
    fixture('f1', 'A', 'B', priced(['A', 2.0], ['B', 2.0], ['C', 2.1], ['D', 2.6]), null),
    fixture('f2', 'C', 'D', priced(['A', 4.0], ['B', 4.0], ['C', 4.1], ['D', 5.5]), null)
  ]
  assert.equal(findBoardValue(items, 'football', { limit: 1 }).length, 1)
})

test('findBoardValue keeps a fighter name as the selection for UFC', () => {
  const items = [
    {
      id: 'u1',
      fighterA: 'Jones',
      fighterB: 'Aspinall',
      markets: [{ key: 'h2h', outcomes: [{ name: 'Jones', allOdds: priced(['A', 2.0], ['B', 2.0], ['C', 2.1], ['D', 2.6]) }] }]
    }
  ]
  const value = findBoardValue(items, 'ufc')
  assert.equal(value[0].matchup, 'Jones v Aspinall')
  assert.equal(value[0].selection, 'Jones')
})

test('findBoardValue tolerates empty input', () => {
  assert.deepEqual(findBoardValue([], 'football'), [])
  assert.deepEqual(findBoardValue(undefined, 'football'), [])
})
