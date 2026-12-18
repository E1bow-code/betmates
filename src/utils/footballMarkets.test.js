// Run with `npm test`. Two jobs: the picker's form -> leg building, and pinning every catalogue market to what the
// settle rules (src/lib/betEvaluation.js) do with it. That second part matters: betEvaluation matches on words, so a
// market name that merely *sounds* like another ("To Score Or Assist") would be settled as that one - and a wrong
// automatic result is worse than a pending one.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FOOTBALL_MARKET_GROUPS,
  FOOTBALL_MARKETS_BY_ID,
  KIND_FIELDS,
  extraFootballMarketGroups,
  buildSelection,
  buildFootballLeg
} from './footballMarkets.js'
import { evaluateLeg } from '../lib/betEvaluation.js'

const fixture = { id: 'f1', homeTeam: 'Spurs', awayTeam: 'Everton', kickoff: '2026-12-26T15:00:00Z' }
const teams = { home: 'Spurs', away: 'Everton' }

// Spurs 3-0 Everton: 9 corners to 2, Kane scored twice and Son once, one yellow each side and a red for Everton's Doucoure.
const game = {
  homeTeam: 'Spurs',
  awayTeam: 'Everton',
  scores: [
    { name: 'Spurs', score: 3 },
    { name: 'Everton', score: 0 }
  ],
  stats: {
    corners: { home: 9, away: 2 },
    cards: [
      { side: 'home', player: 'Cristian Romero', red: false },
      { side: 'away', player: 'Idrissa Gueye', red: false },
      { side: 'away', player: 'Abdoulaye Doucoure', red: true }
    ],
    goals: [
      { side: 'home', player: 'Harry Kane', half: 1 },
      { side: 'home', player: 'Son Heung-min', half: 2 },
      { side: 'home', player: 'Harry Kane', half: 2 }
    ]
  }
}

// One legal set of form values per kind, so every market can be built.
const SAMPLE = {
  result3: { pick: 'Spurs' },
  result2: { pick: 'Spurs' },
  yesno: { pick: 'Yes' },
  total: { side: 'Over', line: '9.5' },
  teamTotal: { team: 'Spurs', side: 'Over', line: '4.5' },
  team: { team: 'Spurs' },
  handicap: { team: 'Spurs', line: '-1.5' },
  player: { player: 'Harry Kane' },
  playerLine: { player: 'Harry Kane', atLeast: '2' },
  score: { home: '3', away: '0' },
  text: { text: 'Spurs & Over 2.5' },
  margin: { team: 'Spurs', margin: '3 goals' }
}

const allMarkets = FOOTBALL_MARKET_GROUPS.flatMap((g) => g.markets)

test('market ids are unique and every kind has a form', () => {
  assert.equal(new Set(allMarkets.map((m) => m.id)).size, allMarkets.length)
  for (const m of allMarkets) assert.ok(KIND_FIELDS[m.kind], `${m.id} has an unknown kind ${m.kind}`)
  assert.equal(Object.keys(FOOTBALL_MARKETS_BY_ID).length, allMarkets.length)
})

test('covers the corners, shots, cards and goalscorer markets a bookmaker lists', () => {
  const labels = new Set(allMarkets.map((m) => m.label))
  for (const want of [
    'Total Match Corners',
    'Each Team Total Corners',
    'Corners Handicap',
    'Player Shots On Target',
    'Team To Have 9 Or More Shots',
    'Match Shots',
    'Player Shown a Card',
    'Over/Under Cards',
    'Player To Commit A Foul',
    'Player to Score',
    'Anytime Assist',
    'Correct Score',
    'Winning Margin',
    'Goalkeeper Saves'
  ]) {
    assert.ok(labels.has(want), `missing ${want}`)
  }
})

test('every market builds a leg from a complete form', () => {
  for (const m of allMarkets) {
    const res = buildFootballLeg({ market: m, fixture, fields: SAMPLE[m.kind], odds: 2.5 })
    assert.ok(res.leg, `${m.id}: ${res.error}`)
    assert.equal(res.leg.event, 'Spurs v Everton')
    assert.equal(res.leg.market, m.name)
    assert.equal(res.leg.odds, 2.5)
    assert.equal(res.leg.sport, 'football')
    assert.equal(res.leg.eventId, 'f1')
    assert.ok(res.leg.selection.length > 1)
  }
})

test('an incomplete form or unreadable odds is refused with a reason', () => {
  const total = FOOTBALL_MARKETS_BY_ID['corners-total']
  assert.match(buildFootballLeg({ market: total, fixture, fields: { side: 'Over', line: '' }, odds: 2 }).error, /line/i)
  assert.match(buildFootballLeg({ market: total, fixture, fields: { side: 'Over', line: '9.5' }, odds: null }).error, /odds/i)
  assert.match(buildFootballLeg({ market: total, fixture, fields: { side: 'Over', line: '9.5' }, odds: 1 }).error, /odds/i)
  assert.match(buildSelection(FOOTBALL_MARKETS_BY_ID['player-score'], teams, { player: '' }).error, /player/i)
  assert.match(buildSelection(FOOTBALL_MARKETS_BY_ID['correct-score'], teams, { home: '2', away: '' }).error, /score/i)
  assert.match(buildSelection(FOOTBALL_MARKETS_BY_ID['corners-total'], teams, { side: 'Over', line: '-1' }).error, /line/i)
})

test('selections come out in the shape the settle rules read', () => {
  const sel = (id, fields) => buildSelection(FOOTBALL_MARKETS_BY_ID[id], teams, fields).selection
  assert.equal(sel('corners-total', { side: 'Under', line: '10,5' }), 'Under 10.5')
  assert.equal(sel('corners-team', { team: 'Everton', side: 'Over', line: '3.5' }), 'Everton Over 3.5')
  assert.equal(sel('handicap', { team: 'Spurs', line: '1' }), 'Spurs +1')
  assert.equal(sel('handicap', { team: 'Everton', line: '-0.5' }), 'Everton -0.5')
  assert.equal(sel('correct-score', { home: '2', away: '1' }), '2-1')
  assert.equal(sel('winning-margin', { team: 'Draw' }), 'Draw')
  assert.equal(sel('winning-margin', { team: 'Spurs', margin: '2 goals' }), 'Spurs by 2 goals')
  assert.equal(sel('player-sot', { player: '  Son   Heung-min ', atLeast: '3' }), 'Son Heung-min 3+')
})

test('markets the feed already prices are not offered twice', () => {
  const none = extraFootballMarketGroups([])
  assert.ok(none.flatMap((g) => g.markets).some((m) => m.id === 'btts'))
  const feed = ['1X2', 'Over/Under 2.5 Goals', 'Both Teams to Score', 'Draw No Bet', 'Anytime Goalscorer', 'Alternate Total Goals']
  const left = extraFootballMarketGroups(feed).flatMap((g) => g.markets).map((m) => m.id)
  for (const dup of ['match-odds', 'goals-ou', 'btts', 'draw-no-bet', 'player-score']) assert.ok(!left.includes(dup), `${dup} still offered`)
  assert.ok(left.includes('corners-total'))
  assert.ok(extraFootballMarketGroups(feed).every((g) => g.markets.length > 0))
})

// ---- what the settle rules do with each market ---------------------------------------------------------------------

const settle = (id, fields) => {
  const res = buildFootballLeg({ market: FOOTBALL_MARKETS_BY_ID[id], fixture, fields, odds: 2 })
  assert.ok(res.leg, res.error)
  return evaluateLeg(res.leg, [game])
}

test('corners, cards and scorer markets settle themselves from the match stats', () => {
  assert.equal(settle('corners-total', { side: 'Over', line: '9.5' }), 'won') // 11 corners
  assert.equal(settle('corners-total', { side: 'Under', line: '9.5' }), 'lost')
  assert.equal(settle('corners-ou', { side: 'Over', line: '12.5' }), 'lost')
  assert.equal(settle('corners-team', { team: 'Spurs', side: 'Over', line: '8.5' }), 'won')
  assert.equal(settle('corners-team', { team: 'Everton', side: 'Over', line: '3.5' }), 'lost')
  assert.equal(settle('corners-match-bet', { pick: 'Spurs' }), 'won')
  assert.equal(settle('cards-total', { side: 'Over', line: '2.5' }), 'won') // 2 yellows + a red: 3 (or 4) either way
  assert.equal(settle('cards-total', { side: 'Over', line: '3.5' }), 'undetermined') // 3 or 4 - books differ on a red, so say so
  assert.equal(settle('cards-team', { team: 'Everton', side: 'Over', line: '1.5' }), 'won')
  assert.equal(settle('player-carded', { player: 'Cristian Romero' }), 'won')
  assert.equal(settle('player-carded', { player: 'Pedro Porro' }), 'lost')
  assert.equal(settle('red-card', { player: 'Abdoulaye Doucoure' }), 'won')
  assert.equal(settle('player-score', { player: 'Son Heung-min' }), 'won')
  assert.equal(settle('player-score', { player: 'Richarlison' }), 'lost')
  assert.equal(settle('player-score-multi', { player: 'Harry Kane' }), 'won')
  assert.equal(settle('player-score-multi', { player: 'Son Heung-min' }), 'lost')
  assert.equal(settle('goals-ou', { side: 'Over', line: '2.5' }), 'won')
  assert.equal(settle('correct-score', { home: '3', away: '0' }), 'won')
  assert.equal(settle('correct-score', { home: '2', away: '0' }), 'lost')
  assert.equal(settle('match-odds', { pick: 'Spurs' }), 'won')
  assert.equal(settle('match-odds', { pick: 'Everton' }), 'lost')
  assert.equal(settle('btts', { pick: 'No' }), 'won')
  assert.equal(settle('draw-no-bet', { pick: 'Spurs' }), 'won')
  // markets a score settles (3-0): margin, handicap, win to nil, combos, score combinations
  assert.equal(settle('winning-margin', { team: 'Spurs', margin: '3 goals' }), 'won')
  assert.equal(settle('winning-margin', { team: 'Spurs', margin: '2 goals' }), 'lost')
  assert.equal(settle('winning-margin', { team: 'Draw' }), 'lost')
  assert.equal(settle('handicap', { team: 'Everton', line: '+1.5' }), 'lost')
  assert.equal(settle('handicap', { team: 'Spurs', line: '-2.5' }), 'won')
  assert.equal(settle('handicap', { team: 'Spurs', line: '-3' }), 'void')
  assert.equal(settle('corners-handicap', { team: 'Spurs', line: '-2.5' }), 'won') // 9-2 corners
  assert.equal(settle('win-to-nil', { team: 'Spurs' }), 'won')
  assert.equal(settle('win-to-nil', { team: 'Everton' }), 'lost')
  assert.equal(settle('correct-score-combo', { text: '1-0, 2-0 or 3-0' }), 'won')
  assert.equal(settle('correct-score-combo', { text: '1-0, 2-0 or 2-1' }), 'lost')
  assert.equal(settle('result-and-goals', { text: 'Spurs & Over 2.5' }), 'won')
  assert.equal(settle('result-and-goals', { text: 'Over 2.5 & Spurs' }), 'won')
  assert.equal(settle('result-and-goals', { text: 'Everton & Over 2.5' }), 'lost')
  assert.equal(settle('result-and-goals', { text: 'Spurs & Under 2.5' }), 'lost')
})

// A market whose result the rules can't know must stay pending, never be guessed from the score. These are the ones
// that share words with a market they DO settle ("score", "anytime", "correct score", "over 2.5") - and the ones that
// need the match detail, which this game doesn't carry (see betEvaluation.detail.test.js for those with it).
test('everything else stays undetermined rather than being guessed', () => {
  const stays = [
    ['score-or-assist', { player: 'Harry Kane' }], // Kane scored: "to score" would say won; an assist-only player would be "lost"
    ['score-or-assist', { player: 'Richarlison' }],
    ['anytime-assist', { player: 'Harry Kane' }],
    ['anytime-assist', { player: 'Richarlison' }],
    ['score-or-card', { player: 'Harry Kane' }],
    ['score-or-card', { player: 'Cristian Romero' }],
    ['to-qualify', { pick: 'Spurs' }],
    ['shots-match', { side: 'Over', line: '24.5' }],
    ['shots-team', { team: 'Spurs', side: 'Over', line: '12.5' }],
    ['sot-team', { team: 'Spurs', side: 'Over', line: '4.5' }],
    ['team-5-shots', { team: 'Spurs' }],
    ['most-sot', { pick: 'Spurs' }],
    ['player-sot', { player: 'Harry Kane', atLeast: '1' }],
    ['player-shots', { player: 'Harry Kane', atLeast: '3' }],
    ['player-foul', { player: 'Cristian Romero' }],
    ['player-fouled', { player: 'Harry Kane' }],
    ['player-foul-inv', { player: 'Harry Kane', atLeast: '2' }],
    ['cards-each-half', { text: 'Over 1.5 in each half' }],
    ['most-cards-half', { text: 'Spurs in the 1st half' }],
    ['corners-1h', { side: 'Over', line: '4.5' }],
    ['corners-each-half', { text: 'Over 4.5 in each half' }],
    ['corners-race', { text: 'Spurs first to 5 corners' }],
    ['goals-corners-half', { text: 'Over 1.5 goals & 4.5 corners' }],
    ['gk-saves', { player: 'Jordan Pickford', atLeast: '3' }],
    ['gk-saves-1h', { player: 'Jordan Pickford', atLeast: '2' }]
  ]
  for (const [id, fields] of stays) {
    // The sample fields for a kind can be overridden per case; fall back to the kind's sample.
    const m = FOOTBALL_MARKETS_BY_ID[id]
    const f = fields && Object.keys(fields).length ? fields : SAMPLE[m.kind]
    const outcome = settle(id, f)
    assert.equal(outcome, 'undetermined', `${id} (${f.player ?? f.text ?? f.team ?? ''}) was settled as ${outcome}`)
  }
})
