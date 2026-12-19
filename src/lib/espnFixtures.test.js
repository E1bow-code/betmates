import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeUpcoming, mergeUpcoming, ESPN_FOOTBALL_LEAGUES } from './espnFixtures.js'

const league = { competition: 'EPL', sportKey: 'soccer_epl' }
const NOW = Date.parse('2026-12-20T12:00:00Z')
const event = (id, date, state, home = 'Arsenal', away = 'Chelsea') => ({
  id,
  date,
  competitions: [
    {
      status: { type: { state } },
      competitors: [
        { homeAway: 'away', team: { displayName: away } },
        { homeAway: 'home', team: { displayName: home } }
      ]
    }
  ]
})

test('keeps games that have not started, priced with nothing', () => {
  const out = normalizeUpcoming({ events: [event('1', '2026-12-26T12:30Z', 'pre')] }, league, NOW)
  assert.deepEqual(out, [
    { id: 'espn-1', competition: 'EPL', sportKey: 'soccer_epl', homeTeam: 'Arsenal', awayTeam: 'Chelsea', kickoff: '2026-12-26T12:30:00.000Z', status: 'scheduled', markets: [] }
  ])
})

test('drops live, finished, already-kicked-off and malformed games without losing the rest', () => {
  const out = normalizeUpcoming(
    { events: [event('1', '2026-12-26T12:30Z', 'in'), event('2', '2026-12-19T12:30Z', 'post'), event('3', '2026-12-20T11:00Z', 'pre'), { id: '4' }, null, event('5', '2026-12-27T15:00Z', 'pre')] },
    league,
    NOW
  )
  assert.deepEqual(out.map((f) => f.id), ['espn-5'])
})

test('an empty or odd response is just no games', () => {
  assert.deepEqual(normalizeUpcoming(null, league, NOW), [])
  assert.deepEqual(normalizeUpcoming({ events: 'nope' }, league, NOW), [])
})

test('merging sorts by kickoff and never lists a game twice', () => {
  const a = { id: 'espn-1', kickoff: '2026-12-27T15:00:00.000Z' }
  const b = { id: 'espn-2', kickoff: '2026-12-26T12:30:00.000Z' }
  assert.deepEqual(mergeUpcoming([[a], [b, a]]).map((f) => f.id), ['espn-2', 'espn-1'])
})

test('covers the same leagues, under the same names, as the odds feed', () => {
  assert.deepEqual(ESPN_FOOTBALL_LEAGUES.map((l) => l.sportKey), ['soccer_epl', 'soccer_efl_champ', 'soccer_scotland_premiership', 'soccer_uefa_champs_league', 'soccer_usa_mls'])
})

import { americanToDecimal } from './espnFixtures.js'

test('American odds convert to decimal, and rubbish is not a price', () => {
  assert.equal(americanToDecimal('+125'), 2.25)
  assert.equal(americanToDecimal('-115'), 1.87)
  assert.equal(americanToDecimal(245), 3.45)
  assert.equal(americanToDecimal('-200'), 1.5)
  for (const bad of [null, undefined, '', 'EVEN', 0, 50, 'n/a']) assert.equal(americanToDecimal(bad), null)
})

const priced = (ml, extra = {}) => ({
  id: '9',
  date: '2026-12-26T12:30Z',
  competitions: [
    {
      status: { type: { state: 'pre' } },
      competitors: [
        { homeAway: 'home', team: { displayName: 'Villa' } },
        { homeAway: 'away', team: { displayName: 'Leeds' } }
      ],
      odds: [{ provider: { name: 'DraftKings' }, moneyline: ml, overUnder: 2.5, total: { over: { close: { odds: '-115' } }, under: { close: { odds: '-110' } } }, ...extra }]
    }
  ]
})
const ML = { home: { close: { odds: '+125' } }, draw: { close: { odds: '+245' } }, away: { close: { odds: '+205' } } }

test('carries ESPN prices into the odds feed shape, named for the real bookmaker and with no link', () => {
  const [g] = normalizeUpcoming({ events: [priced(ML)] }, league, NOW)
  const h2h = g.markets.find((m) => m.key === 'h2h')
  assert.deepEqual(h2h.outcomes.map((o) => [o.name, o.team, o.bestOdds.decimal, o.bestOdds.bookmaker]), [
    ['Home', 'Villa', 2.25, 'DraftKings'],
    ['Draw', null, 3.45, 'DraftKings'],
    ['Away', 'Leeds', 3.05, 'DraftKings']
  ])
  assert.deepEqual(g.markets.find((m) => m.key === 'totals').outcomes.map((o) => [o.name, o.bestOdds.decimal]), [['Over', 1.87], ['Under', 1.91]])
  assert.equal(JSON.stringify(g).includes('http'), false)
})

test('a 1X2 missing one result is dropped, and totals only count at the 2.5 line', () => {
  const [g] = normalizeUpcoming({ events: [priced({ home: ML.home, away: ML.away }, { overUnder: 3.5 })] }, league, NOW)
  assert.deepEqual(g.markets, [])
})
