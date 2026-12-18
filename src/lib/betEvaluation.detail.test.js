// The markets that need ESPN's match detail (shots, fouls, assists, saves), settled against a REAL finished match:
// Arsenal 4-1 AFC Bournemouth (ESPN event 401878746). The numbers below are read straight off that match - Arsenal 13
// shots / 8 on target, Bournemouth 18 / 3; Ødegaard 3 shots all on target and two goals; Tyler Adams 3 fouls; Petrovic
// 4 saves; Tzolis and Kluivert an assist each; Christie the only booking.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { evaluateLeg } from './betEvaluation.js'
import { normalizeSummary } from './espnResults.js'

const detail = normalizeSummary(JSON.parse(readFileSync(new URL('./fixtures/espn-summary-arsenal-bournemouth.json', import.meta.url), 'utf8')), '401878746')
const game = (withDetail = true) => ({
  source: 'espn',
  id: '401878746',
  homeTeam: 'Arsenal',
  awayTeam: 'AFC Bournemouth',
  scores: [{ name: 'Arsenal', score: 4 }, { name: 'AFC Bournemouth', score: 1 }],
  stats: {
    corners: { home: 5, away: 6 },
    goals: [
      { player: 'Martin Ødegaard', side: 'home', half: 1 },
      { player: 'Bruno Guimarães', side: 'home', half: 1 },
      { player: 'James Hill', side: 'away', half: 2 },
      { player: 'Martin Ødegaard', side: 'home', half: 2 },
      { player: 'Kai Havertz', side: 'home', half: 2 }
    ],
    cards: [{ player: 'Ryan Christie', side: 'away', red: false }],
    ...(withDetail ? { teamStats: detail.teamStats, players: detail.players } : {})
  }
})
const leg = (market, selection) => ({ sport: 'football', event: 'Arsenal v Bournemouth', market, selection, odds: 2 })
const settle = (market, selection, g = game()) => evaluateLeg(leg(market, selection), [g])

test('player shots on target and shots, as "N+" or over/under, read off the real player rows', () => {
  assert.equal(settle('Player Shots On Target', 'Martin Ødegaard 3+'), 'won')
  assert.equal(settle('Player Shots On Target', 'Martin Ødegaard 4+'), 'lost')
  assert.equal(settle('Player Shots On Target', 'Odegaard Over 2.5'), 'won') // accent-free typing still finds him
  assert.equal(settle('Player Shots On Target', 'Rayan Over 1.5'), 'lost') // 1 on target
  assert.equal(settle('Player Shots', 'Rayan 4+'), 'won')
  assert.equal(settle('Player Shots', 'Rayan 5+'), 'lost')
  assert.equal(settle('Player Shots On Target', 'Kai Havertz'), 'won') // no number means 1+
})

test('a player who never got on the pitch voids the bet; a name that matches nobody is left alone', () => {
  assert.equal(settle('Player Shots On Target', 'Mikel Merino 1+'), 'void')
  assert.equal(settle('Player Shots On Target', 'Harry Kane 1+'), 'undetermined') // not in either squad: not guessed
  assert.equal(settle('Player Shots On Target', 'Adam Smith 1+'), 'lost') // played, no shots
})

test('fouls committed, fouls suffered and foul involvements', () => {
  assert.equal(settle('Player To Commit A Foul', 'Tyler Adams'), 'won')
  assert.equal(settle('Player To Commit A Foul', 'Martin Ødegaard'), 'lost')
  assert.equal(settle('Player To Be Fouled', 'Bruno Guimarães'), 'won')
  assert.equal(settle('Player To Be Fouled', 'William Saliba'), 'lost')
  assert.equal(settle('Player Foul Involvements', 'Justin Kluivert 4+'), 'won') // 2 + 2
  assert.equal(settle('Player Foul Involvements', 'Justin Kluivert 5+'), 'lost')
})

test('assists, goal-or-assist and goal-or-card', () => {
  assert.equal(settle('Player to Assist', 'Christos Tzolis'), 'won')
  assert.equal(settle('Player to Assist', 'Declan Rice'), 'lost')
  assert.equal(settle('Player Goal or Assist', 'Justin Kluivert'), 'won') // assist only
  assert.equal(settle('Player Goal or Assist', 'James Hill'), 'won') // goal only
  assert.equal(settle('Player Goal or Assist', 'Declan Rice'), 'lost')
  assert.equal(settle('Player Goal or Card', 'Ryan Christie'), 'won') // booked
  assert.equal(settle('Player Goal or Card', 'Martin Ødegaard'), 'won') // scored
  assert.equal(settle('Player Goal or Card', 'Declan Rice'), 'lost')
})

test('goalkeeper saves', () => {
  assert.equal(settle('Goalkeeper Saves', 'David Raya 2+'), 'won')
  assert.equal(settle('Goalkeeper Saves', 'David Raya 3+'), 'lost')
  assert.equal(settle('Goalkeeper Saves', 'Djordje Petrovic Over 3.5'), 'won')
})

test('team and match shots, shots on target, and the "N or more" markets', () => {
  assert.equal(settle('Team Shots On Target', 'Arsenal Over 7.5'), 'won') // 8
  assert.equal(settle('Team Shots On Target', 'Bournemouth Over 3.5'), 'lost') // 3 - and "Bournemouth" finds AFC Bournemouth
  assert.equal(settle('Team Shots', 'Bournemouth Over 17.5'), 'won') // 18
  assert.equal(settle('Team Shots', 'Arsenal Under 13.5'), 'won') // 13
  assert.equal(settle('Match Shots', 'Over 30.5'), 'won') // 31
  assert.equal(settle('Match Shots', 'Under 30.5'), 'lost')
  assert.equal(settle('Team To Have 9 Or More Shots', 'Arsenal'), 'won')
  assert.equal(settle('Team To Have 20 Or More Shots', 'Bournemouth'), 'lost')
  assert.equal(settle('Team To Have 8 Or More Shots On Target', 'Arsenal'), 'won')
  assert.equal(settle('Team To Have 4 Or More Shots On Target', 'Bournemouth'), 'lost')
  assert.equal(settle('Team Most Shots on Target', 'Arsenal'), 'won')
  assert.equal(settle('Team Most Shots on Target', 'Bournemouth'), 'lost')
  assert.equal(settle('Team Most Shots on Target', 'Draw'), 'lost')
})

test('without the match detail, or for anything by half, they stay undetermined', () => {
  assert.equal(settle('Player Shots On Target', 'Martin Ødegaard 3+', game(false)), 'undetermined')
  assert.equal(settle('Team Shots', 'Arsenal Over 7.5', game(false)), 'undetermined')
  assert.equal(settle('Goalkeeper Saves in First Half', 'David Raya 1+'), 'undetermined')
  assert.equal(settle('Team Shots On Target In Each Half', 'Arsenal'), 'undetermined')
  assert.equal(settle('Player To Have 1 or More Shots on Target in Each Half', 'Kai Havertz'), 'undetermined')
  assert.equal(settle('Team Most Shots on Target in Each Half', 'Arsenal'), 'undetermined')
})

test('markets settled from the score: margin, handicap, win to nil, combos (4-1)', () => {
  assert.equal(settle('Winning Margin', 'Arsenal by 3 goals'), 'won')
  assert.equal(settle('Winning Margin', 'Arsenal by 4+ goals'), 'lost')
  assert.equal(settle('Winning Margin', 'Arsenal by 2+ goals'), 'won')
  assert.equal(settle('Winning Margin', 'Bournemouth by 1 goal'), 'lost')
  assert.equal(settle('Handicap', 'Arsenal -2.5'), 'won')
  assert.equal(settle('Handicap', 'Arsenal -3'), 'void')
  assert.equal(settle('Handicap Betting', 'Bournemouth +3.5'), 'won') // 1 + 3.5 > 4
  assert.equal(settle('Corners Handicap', 'Bournemouth -0.5'), 'won') // 6 corners to 5
  assert.equal(settle('To Win to Nil', 'Arsenal'), 'lost') // Bournemouth scored
  assert.equal(settle('Match Odds & Over/Under Goals', 'Arsenal & Over 4.5'), 'won') // 5 goals
  assert.equal(settle('Match Odds & Over/Under Goals', 'Arsenal & Over 3.5'), 'won')
  assert.equal(settle('Match Odds & Over/Under Goals', 'Arsenal & Over 5.5'), 'lost')
  assert.equal(settle('Match Odds & Over/Under Goals', 'Draw & Under 5.5'), 'lost')
  assert.equal(settle('Match Odds & Over/Under Goals', 'Arsenal & Over 5'), 'undetermined') // 5 goals lands on a whole line: half the bet is void, so a human settles it
  assert.equal(settle('Score Combinations', '4-1, 3-1 or 2-1'), 'won')
  assert.equal(settle('Score Combinations', '1-0 or 2-0'), 'lost')
})

test('a bet-builder market with a part we cannot read stays with a human', () => {
  assert.equal(settle('Match Odds & Over/Under Goals', 'Arsenal & Some Odd Thing'), 'undetermined')
  assert.equal(settle('Match Odds & Over/Under Goals', 'Arsenal & Over 4'), 'won') // 5 > 4
})

test('players are found however the name is typed: accents, Ø/Æ/ß, first name or surname alone', () => {
  assert.equal(settle('Player Shots On Target', 'Odegaard Over 2.5'), 'won')
  assert.equal(settle('Player Shots On Target', 'Ødegaard 3+'), 'won')
  assert.equal(settle('Player Shots On Target', 'M Odegaard 3+'), 'won')
  assert.equal(settle('Player Shots On Target', 'Bruno Guimaraes 1+'), 'won') // Guimarães
  assert.equal(settle('Player To Commit A Foul', 'Adams'), 'won')
})
