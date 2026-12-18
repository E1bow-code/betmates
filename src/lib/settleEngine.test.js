import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { settleOpenEntries } from './settleEngine.js'
import { normalizeScoreboard } from './espnResults.js'

const espn = normalizeScoreboard(JSON.parse(readFileSync(new URL('./fixtures/espn-serie-a.json', import.meta.url), 'utf8')), 'football')
// The real clock, not a fixed date: settleOpenEntries ages bets against Date.now(), so a hard-coded NOW made the
// "inside the Odds API's 3-day window" test fail once the calendar moved on.
const NOW = Date.now()
const hoursAgo = (h) => new Date(NOW - h * 3600 * 1000).toISOString()
const bet = (id, selections, createdAt = hoursAgo(10)) => ({ id, createdAt, stake: 10, selections })
const leg = (event, market, selection, sport = 'football', extra = {}) => ({ sport, event, market, selection, odds: 2, ...extra })

function mockFetch(routes) {
  const calls = []
  globalThis.fetch = async (url) => {
    calls.push(String(url))
    for (const [prefix, body] of Object.entries(routes)) if (String(url).includes(prefix)) return { ok: true, json: async () => structuredClone(body) } // a copy, as a real response is: the settler hangs detail on the games it gets
    return { ok: false, json: async () => [] }
  }
  return calls
}

test('a football bet settles from ESPN alone - corners and all - with no Odds API call', async () => {
  const calls = mockFetch({ '/api/espn-results': espn })
  const out = await settleOpenEntries([
    bet('a', [leg('Como v Bologna', 'Double Chance', 'Como And Draw'), leg('Como v Bologna', 'Total Corners', 'Over 9.5')]),
    bet('b', [leg('Lecce v Sassuolo', 'Anytime Goalscorer', 'Kristian Thorstvedt')])
  ])
  assert.deepEqual(out.map((o) => [o.entry.id, o.resolved.status]).sort(), [['a', 'won'], ['b', 'won']])
  assert.ok(calls.every((c) => c.includes('/api/espn-results')), calls.join('\n'))
})

test('a leg ESPN has no game for falls back to The Odds API, inside its window', async () => {
  const oddsGame = { homeTeam: 'Aston Villa', awayTeam: 'Everton', scores: [{ name: 'Aston Villa', score: 2 }, { name: 'Everton', score: 0 }] }
  const calls = mockFetch({ '/api/espn-results': [], '/api/scores': [oddsGame] })
  const out = await settleOpenEntries([bet('c', [leg('Aston Villa v Everton', 'Match Result', 'Aston Villa')])])
  assert.equal(out[0].resolved.status, 'won')
  assert.ok(calls.some((c) => c.includes('/api/scores?keys=')))
})

test('an old bet ESPN cannot place does not spend Odds API credits', async () => {
  const calls = mockFetch({ '/api/espn-results': [], '/api/scores': [] })
  const out = await settleOpenEntries([bet('d', [leg('Aston Villa v Everton', 'Match Result', 'Aston Villa')], hoursAgo(24 * 10))])
  assert.equal(out.length, 0)
  assert.ok(!calls.some((c) => c.includes('/api/scores')))
})

test('a game ESPN found but cannot answer is not re-asked of the Odds API', async () => {
  const finish = { source: 'espn', id: 'x', individual: true, homeTeam: 'A One', awayTeam: 'B Two', scores: [{ name: 'A One', score: 1 }, { name: 'B Two', score: 0 }], fight: { winner: 'A One', decision: false, round: 2, elapsedRounds: 1.4 } }
  const calls = mockFetch({ '/api/espn-results': [finish], '/api/scores': [] })
  const out = await settleOpenEntries([bet('e', [leg('A One v B Two', 'Method of Victory', 'A One by KO/TKO', 'ufc')])])
  assert.equal(out.length, 0)
  assert.ok(!calls.some((c) => c.includes('/api/scores')))
})

test('a failed feed settles nothing instead of throwing', async () => {
  mockFetch({})
  assert.deepEqual(await settleOpenEntries([bet('f', [leg('Como v Bologna', 'Match Result', 'Como')])]), [])
})

// ---- markets that need the match detail ----------------------------------------------------------------------------
test('a shots-on-target bet fetches that match\'s detail and settles; a plain result bet makes no detail request', async () => {
  const detail = {
    id: '401874821',
    teamStats: { home: { shots: 14, shotsOnTarget: 6, fouls: 10, offsides: 1, corners: 5, saves: 2, yellow: 1, red: 0 }, away: { shots: 9, shotsOnTarget: 3, fouls: 12, offsides: 2, corners: 3, saves: 4, yellow: 2, red: 0 } },
    players: [
      { name: 'Test Striker', side: 'home', appeared: true, shots: 4, shotsOnTarget: 3, goals: 1, assists: 0, foulsCommitted: 1, foulsSuffered: 2, saves: 0, yellow: 0, red: 0 },
      { name: 'Other Winger', side: 'home', appeared: true, shots: 1, shotsOnTarget: 0, goals: 0, assists: 1, foulsCommitted: 0, foulsSuffered: 0, saves: 0, yellow: 0, red: 0 }
    ]
  }
  const calls = mockFetch({ 'detail=': [detail], '/api/espn-results': espn })
  const out = await settleOpenEntries([
    bet('s1', [leg('Como v Bologna', 'Player Shots On Target', 'Test Striker 3+')]),
    bet('s2', [leg('Como v Bologna', 'Player Shots On Target', 'Test Striker 4+')])
  ])
  assert.deepEqual(out.map((o) => [o.entry.id, o.resolved.status]).sort(), [['s1', 'won'], ['s2', 'lost']])
  const detailCalls = calls.filter((c) => c.includes('detail='))
  assert.equal(detailCalls.length, 1, calls.join('\n')) // one request covers both bets
  assert.ok(detailCalls[0].includes('detail=401874821'))

  const plain = mockFetch({ 'detail=': [detail], '/api/espn-results': espn })
  await settleOpenEntries([bet('p1', [leg('Como v Bologna', 'Match Odds', 'Como')])])
  assert.ok(!plain.some((c) => c.includes('detail=')), plain.join('\n'))
})

test('if the match detail cannot be fetched the bet stays pending - it is not settled on a guess', async () => {
  mockFetch({ '/api/espn-results': espn }) // no 'detail=' route: the mock answers it with a failure
  const out = await settleOpenEntries([bet('d1', [leg('Como v Bologna', 'Player Shots On Target', 'Test Striker 3+')])])
  assert.equal(out.length, 0)
})
