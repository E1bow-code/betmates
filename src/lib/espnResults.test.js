import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalizeScoreboard, espnNeeds, espnDateKey, halfOfMinute } from './espnResults.js'
import { evaluateLeg, evaluateEntry, samePlayer } from './betEvaluation.js'

// Trimmed from real ESPN scoreboard payloads (Serie A and UFC, 12 Dec 2026).
const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const serieA = normalizeScoreboard(load('espn-serie-a.json'), 'football')
const ufc = normalizeScoreboard(load('espn-ufc.json'), 'ufc')
const leg = (event, market, selection, sport = 'football') => ({ sport, event, market, selection })
const como = 'Como v Bologna' // Como 2-1 Bologna; corners 7 + 3; Como scored in 70' and 76', Bologna in 31'; 4 yellows
const lecce = 'Lecce v Sassuolo' // 0-1; Sassuolo scored in 34'; 6 yellows
const cagliari = 'Cagliari v Venezia' // 0-0; corners 6 + 6; 3 yellows

test('football results carry score, corners, goals and cards', () => {
  assert.equal(serieA.length, 3)
  const g = serieA.find((x) => x.homeTeam === 'Como')
  assert.deepEqual(g.scores, [{ name: 'Como', score: 2 }, { name: 'Bologna', score: 1 }])
  assert.deepEqual(g.stats.corners, { home: 7, away: 3 })
  assert.equal(g.stats.goals.length, 3)
  assert.deepEqual(g.stats.goals.map((x) => [x.player, x.side, x.half]), [['Lewis Ferguson', 'away', 1], ['Jacobo Ramón', 'home', 2], ['Álex Valle', 'home', 2]])
  assert.equal(g.stats.cards.length, 4)
})

test('an unfinished or malformed event yields no game', () => {
  assert.deepEqual(normalizeScoreboard({ events: [{ id: '1', competitions: [{ status: { type: { completed: false } }, competitors: [] }] }] }, 'football'), [])
  assert.deepEqual(normalizeScoreboard(null, 'football'), [])
  assert.deepEqual(normalizeScoreboard({ events: [{}] }, 'ufc'), [])
})

test('minutes map to halves, stoppage time included', () => {
  assert.equal(halfOfMinute("34'"), 1)
  assert.equal(halfOfMinute("45'+2'"), 1)
  assert.equal(halfOfMinute("46'"), 2)
  assert.equal(halfOfMinute("90'+4'"), 2)
  assert.equal(halfOfMinute("105'"), 3)
  assert.equal(halfOfMinute(undefined), null)
})

test('corners: totals, team totals and most-corners', () => {
  assert.equal(evaluateLeg(leg(como, 'Total Corners', 'Over 9.5'), serieA), 'won') // 10 corners
  assert.equal(evaluateLeg(leg(como, 'Total Corners', 'Over 10.5'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(como, 'Total Corners', 'Over 10'), serieA), 'void') // exact line: push
  assert.equal(evaluateLeg(leg(como, 'Como Corners', 'Over 6.5'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'Corners - Bologna', 'Over 3.5'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(cagliari, 'Most Corners', 'Draw'), serieA), 'won') // 6-6
  assert.equal(evaluateLeg(leg(como, 'Most Corners', 'Como'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'Corners Race', 'Como to 5'), serieA), 'undetermined')
})

test('cards: totals, and a red-card ambiguity is never guessed', () => {
  assert.equal(evaluateLeg(leg(lecce, 'Total Cards', 'Over 5.5'), serieA), 'won') // 6 yellows, no red
  assert.equal(evaluateLeg(leg(lecce, 'Total Cards', 'Under 5.5'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(como, 'Booking Points', 'Over 35.5'), serieA), 'won') // 4 yellows = 40
  const withRed = { ...serieA[2], stats: { ...serieA[2].stats, cards: [...serieA[2].stats.cards, { player: 'X', side: 'home', red: true }] } }
  // 4 yellows + 1 red: 5 cards or 6 depending on the book - over 4.5 is won either way, over 5.5 isn't settled.
  assert.equal(evaluateLeg(leg(como, 'Total Cards', 'Over 4.5'), [withRed]), 'won')
  assert.equal(evaluateLeg(leg(como, 'Total Cards', 'Over 5.5'), [withRed]), 'undetermined')
  assert.equal(evaluateLeg(leg(lecce, 'Player to be booked', "Konan N’Dri to be booked"), serieA), 'won')
  assert.equal(evaluateLeg(leg(lecce, 'Player to be booked', 'Marco Verratti to be booked'), serieA), 'lost')
})

test('goalscorers: anytime, first, last, brace; unmatched player loses only when the goals add up', () => {
  assert.equal(evaluateLeg(leg(como, 'Anytime Goalscorer', 'Jacobo Ramón'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'Anytime Goalscorer', 'Ramon'), serieA), 'won') // surname, no accent
  assert.equal(evaluateLeg(leg(como, 'Anytime Goalscorer', 'Nico Paz'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(como, 'First Goalscorer', 'Lewis Ferguson'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'First Goalscorer', 'Jacobo Ramón'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(como, 'Last Goalscorer', 'Álex Valle'), serieA), 'won')
  assert.equal(evaluateLeg(leg(cagliari, 'First Goalscorer', 'No Goalscorer'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'To Score 2 or More Goals', 'Jacobo Ramón'), serieA), 'lost') // only one goal
  // Goals that don't add up to the final score (feed gap): can't call a loss.
  const gappy = { ...serieA[2], stats: { ...serieA[2].stats, goals: serieA[2].stats.goals.slice(0, 1) } }
  assert.equal(evaluateLeg(leg(como, 'Anytime Goalscorer', 'Nico Paz'), [gappy]), 'undetermined')
  assert.equal(evaluateLeg(leg(como, 'Anytime Goalscorer', 'Lewis Ferguson'), [gappy]), 'won')
})

test('halves: first-half goals, half-time result and HT/FT', () => {
  assert.equal(evaluateLeg(leg(como, '1st Half Goals', 'Over 0.5'), serieA), 'won') // Ferguson 31'
  assert.equal(evaluateLeg(leg(como, '1st Half Goals', 'Over 1.5'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(como, '2nd Half Goals', 'Over 1.5'), serieA), 'won') // 70' and 76'
  assert.equal(evaluateLeg(leg(como, 'Half Time Result', 'Bologna'), serieA), 'won') // 0-1 at the break
  assert.equal(evaluateLeg(leg(como, 'Half Time/Full Time', 'Bologna/Como'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'Half Time/Full Time', 'Como/Como'), serieA), 'lost')
})

test('correct score, either orientation', () => {
  assert.equal(evaluateLeg(leg(como, 'Correct Score', '2-1'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'Correct Score', 'Bologna 1-2'), serieA), 'won') // team's own score first
  assert.equal(evaluateLeg(leg(como, 'Correct Score', '1-0'), serieA), 'lost')
})

test('a knockout decided in extra time is not settled against 90-minute markets', () => {
  const aet = { ...serieA[2], extraTime: true }
  assert.equal(evaluateLeg(leg(como, 'Match Result', 'Como'), [aet]), 'undetermined')
})

test('the plain markets still work on an ESPN game', () => {
  assert.equal(evaluateLeg(leg(como, 'Match Result', 'Como to win'), serieA), 'won')
  assert.equal(evaluateLeg(leg(como, 'Double Chance', 'Bologna And Draw'), serieA), 'lost')
  assert.equal(evaluateLeg(leg('AC Milan v Como', 'Match Result', 'Como'), serieA), 'undetermined') // not that game
})

test('samePlayer: surname must match, first name or initial must agree', () => {
  assert.equal(samePlayer('Mo Salah', 'Mohamed Salah'), true)
  assert.equal(samePlayer('E. Haaland', 'Erling Haaland'), true)
  assert.equal(samePlayer('Haaland', 'Erling Haaland'), true)
  assert.equal(samePlayer('Bruno Fernandes', 'Bruno Guimarães'), false)
  assert.equal(samePlayer('Jose Sa', 'Pedro Sa'), false)
})

// --- UFC ---------------------------------------------------------------------------------------------------------
test('fight results: winner, and how it ended', () => {
  assert.equal(ufc.length, 2)
  const f = ufc.find((g) => g.homeTeam === 'Roque Conceição')
  assert.equal(f.fight.winner, 'Roque Conceição')
  assert.equal(f.fight.decision, true)
  assert.equal(f.fight.elapsedRounds, 3)
})

test('fights: winner either way round, distance, rounds, method', () => {
  const fl = (market, selection, event = 'Nilson Rojas v Roque Conceicao') => leg(event, market, selection, 'ufc')
  assert.equal(evaluateLeg(fl('Moneyline', 'Roque Conceição'), ufc), 'won') // listed the other way round
  assert.equal(evaluateLeg(fl('Moneyline', 'Nilson Rojas'), ufc), 'lost')
  assert.equal(evaluateLeg(fl('Fight Winner', 'Roque Conceição'), ufc), 'won')
  assert.equal(evaluateLeg(fl('Fight to go the distance', 'Yes'), ufc), 'won')
  assert.equal(evaluateLeg(fl('Total Rounds', 'Over 2.5'), ufc), 'won')
  assert.equal(evaluateLeg(fl('Total Rounds', 'Under 2.5'), ufc), 'lost')
  assert.equal(evaluateLeg(fl('Method of Victory', 'Roque Conceição by Decision'), ufc), 'won')
  assert.equal(evaluateLeg(fl('Method of Victory', 'Roque Conceição by KO/TKO'), ufc), 'lost') // it went to the cards
  assert.equal(evaluateLeg(fl('Method of Victory', 'Nilson Rojas by KO/TKO'), ufc), 'lost') // wrong fighter
})

test('a finish: KO/TKO vs submission is not guessed, the rest is', () => {
  const finish = { source: 'espn', id: 'x', individual: true, homeTeam: 'A One', awayTeam: 'B Two', scores: [{ name: 'A One', score: 1 }, { name: 'B Two', score: 0 }], fight: { winner: 'A One', decision: false, round: 2, scheduledRounds: 3, elapsedRounds: 1.4 } }
  const fl = (market, selection) => leg('A One v B Two', market, selection, 'ufc')
  assert.equal(evaluateLeg(fl('Method of Victory', 'A One by KO/TKO'), [finish]), 'undetermined')
  assert.equal(evaluateLeg(fl('Method of Victory', 'A One by Decision'), [finish]), 'lost')
  assert.equal(evaluateLeg(fl('Fight to go the distance', 'No'), [finish]), 'won')
  assert.equal(evaluateLeg(fl('Total Rounds', 'Under 1.5'), [finish]), 'won')
  assert.equal(evaluateLeg(fl('Total Rounds', 'Over 1.5'), [finish]), 'lost')
})

// --- which days to ask for ---------------------------------------------------------------------------------------
test('espnNeeds asks only for the days around each leg, per covered sport', () => {
  const now = new Date('2026-12-12T20:00:00Z').getTime()
  const needs = espnNeeds(
    [
      { createdAt: '2026-12-11T10:00:00Z', selections: [{ sport: 'football', kickoff: '2026-12-11T15:00:00Z' }, { sport: 'tennis' }] },
      { createdAt: '2026-10-01T10:00:00Z', selections: [{ sport: 'football' }] } // far too old
    ],
    now
  )
  assert.deepEqual(Object.keys(needs), ['football'])
  assert.deepEqual(needs.football, ['20261210', '20261211', '20261212'])
  assert.equal(espnDateKey(now), '20261212')
})

test('a whole bet settles from ESPN data: double chance + corners + scorer', () => {
  const entry = { selections: [leg(como, 'Double Chance', 'Como And Draw'), leg(como, 'Total Corners', 'Over 9.5'), leg(como, 'Anytime Goalscorer', 'Jacobo Ramón')] }
  assert.equal(evaluateEntry(entry, serieA, []), 'won')
})

test('how slips shorten club names still finds the game', () => {
  const g = (home, away) => [{ homeTeam: home, awayTeam: away, scores: [{ name: home, score: 3 }, { name: away, score: 3 }] }]
  const draw = (event, games) => evaluateLeg(leg(event, 'Match Result', 'Draw'), games)
  assert.equal(draw('Man City v Chelsea FC', g('Manchester City', 'Chelsea')), 'won')
  assert.equal(draw('Spurs v Man Utd', g('Tottenham Hotspur', 'Manchester United')), 'won')
  assert.equal(draw('Wolves v Nottm Forest', g('Wolverhampton Wanderers', 'Nottingham Forest')), 'won')
  assert.equal(draw('Man City v Chelsea', g('Manchester United', 'Chelsea')), 'undetermined') // not that game
})

test('a team to score first is judged by the side, never as if it were a player', () => {
  assert.equal(evaluateLeg(leg(como, 'Team to Score First', 'Bologna'), serieA), 'won') // Ferguson, 31'
  assert.equal(evaluateLeg(leg(como, 'Team to Score First', 'Como'), serieA), 'lost')
  assert.equal(evaluateLeg(leg(como, 'Team to Score Last', 'Como'), serieA), 'won')
  assert.equal(evaluateLeg(leg(lecce, 'First Team to Score', 'Lecce'), serieA), 'lost')
})

test('a fight settles even when the bookmaker spells a first name differently from the results feed', () => {
  const g = [{ individual: true, homeTeam: 'Damian Pinas', awayTeam: 'Chris Ewert', scores: [{ name: 'Damian Pinas', score: 1 }, { name: 'Chris Ewert', score: 0 }], fight: { winner: 'Damian Pinas', decision: true } }]
  assert.equal(evaluateLeg(leg('Christopher Ewert v Damian Pinas', 'Moneyline', 'Damian Pinas', 'ufc'), g), 'won')
  assert.equal(evaluateLeg(leg('Christopher Ewert v Damian Pinas', 'Moneyline', 'Christopher Ewert', 'ufc'), g), 'lost')
})

test('a pick on a fighter the bookmaker spells differently is judged against the right fighter', () => {
  const g = [{ individual: true, homeTeam: 'Damian Pinas', awayTeam: 'Chris Ewert', scores: [{ name: 'Damian Pinas', score: 0 }, { name: 'Chris Ewert', score: 1 }], fight: { winner: 'Chris Ewert', decision: false, round: 1, elapsedRounds: 0.5 } }]
  assert.equal(evaluateLeg(leg('Damian Pinas v Christopher Ewert', 'Moneyline', 'Christopher Ewert', 'ufc'), g), 'won')
  assert.equal(evaluateLeg(leg('Damian Pinas v Christopher Ewert', 'Fight Winner', 'Christopher Ewert', 'ufc'), g), 'won')
  assert.equal(evaluateLeg(leg('Damian Pinas v Christopher Ewert', 'Moneyline', 'Damian Pinas', 'ufc'), g), 'lost')
})

// ---- match detail (shots, fouls, assists, saves) ----------------------------------------------------------------
import { normalizeSummary, needsMatchDetail } from './espnResults.js'
const SUMMARY = JSON.parse(readFileSync(new URL('./fixtures/espn-summary-arsenal-bournemouth.json', import.meta.url), 'utf8'))

test('a match summary becomes team totals and a row per player', () => {
  const d = normalizeSummary(SUMMARY, '401878746')
  assert.equal(d.id, '401878746')
  assert.deepEqual(d.teamStats.home, { shots: 13, shotsOnTarget: 8, fouls: 6, offsides: 2, corners: 5, saves: 2, yellow: 0, red: 0 })
  assert.deepEqual(d.teamStats.away, { shots: 18, shotsOnTarget: 3, fouls: 12, offsides: 0, corners: 6, saves: 4, yellow: 1, red: 0 })
  const odegaard = d.players.find((p) => p.name === 'Martin Ødegaard')
  assert.deepEqual(odegaard, { name: 'Martin Ødegaard', side: 'home', appeared: true, shots: 3, shotsOnTarget: 3, goals: 2, assists: 0, foulsCommitted: 0, foulsSuffered: 1, saves: 0, yellow: 0, red: 0 })
  assert.equal(d.players.find((p) => p.name === 'Djordje Petrovic').saves, 4)
  assert.equal(d.players.find((p) => p.name === 'Tyler Adams').foulsCommitted, 3)
  assert.equal(d.players.find((p) => p.name === 'Ryan Christie').yellow, 1)
})

test('the player rows add up to the team totals', () => {
  const d = normalizeSummary(SUMMARY)
  for (const side of ['home', 'away']) {
    const mine = d.players.filter((p) => p.side === side)
    assert.equal(mine.reduce((a, p) => a + p.shotsOnTarget, 0), d.teamStats[side].shotsOnTarget)
    assert.equal(mine.reduce((a, p) => a + p.foulsCommitted, 0), d.teamStats[side].fouls)
  }
})

test('an unexpected summary shape is "can\'t check", not a guess', () => {
  assert.equal(normalizeSummary(null), null)
  assert.equal(normalizeSummary({}), null)
  assert.equal(normalizeSummary({ boxscore: { teams: [{}, {}] }, rosters: [] }), null)
  assert.equal(normalizeSummary({ ...SUMMARY, rosters: [] }), null)
})

test('only bets that talk about shots, fouls, assists or saves ask for the match detail', () => {
  assert.equal(needsMatchDetail({ market: 'Player Shots On Target', selection: 'Harry Kane 2+' }), true)
  assert.equal(needsMatchDetail({ market: 'Player To Commit A Foul', selection: 'Rice' }), true)
  assert.equal(needsMatchDetail({ market: 'Player to Assist', selection: 'Saka' }), true)
  assert.equal(needsMatchDetail({ market: 'Goalkeeper Saves', selection: 'Raya 3+' }), true)
  assert.equal(needsMatchDetail({ market: 'Match Odds', selection: 'Arsenal' }), false)
  assert.equal(needsMatchDetail({ market: 'Total Match Corners', selection: 'Over 9.5' }), false)
})
