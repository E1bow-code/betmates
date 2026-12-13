// @ts-check
// The Slipmates Cup: a public, FREE leaderboard whose results nobody can talk their way into.
//
// The rule that makes it checkable: a player logs a bet (or scans a slip) BEFORE kickoff, and the SERVER then
// re-derives everything that matters from its own data, ignoring what the client says about it:
//   - the fixture and its kickoff come from the odds feed, not from the bet the player typed;
//   - the price is the feed's best price at that moment, NOT the odds the player entered;
//   - the stake is a flat 1 unit, NOT what the player wrote;
//   - the time is the database's clock (cup_entries.entered_at default now()), which a client cannot set;
//   - the result is settled by the same automatic engine as every other bet (settleEngine.js).
// So typing a bigger price, a bigger stake or a later time gains nothing, and lying about having placed the bet
// gains nothing either - a made-up pick scores exactly what the same pick made honestly would. A bet the feed
// can't vouch for (an unknown match, a market we don't price) simply doesn't count towards the Cup.
//
// Pure and I/O-free so the Netlify function that enforces it, the browser and `npm test` all run the same code.
import { teamsMatch } from './betEvaluation.js'

export const CUPS = [
  {
    key: 'festive-2026',
    name: 'Festive Cup',
    blurb: 'Boxing Day to New Year',
    startsAt: '2026-12-26T00:00:00.000Z',
    endsAt: '2027-01-01T23:59:59.000Z'
  }
]

/** Fewest settled picks before someone can top the board - stops one lucky pick being a "winner". */
export const MIN_SETTLED_FOR_BOARD = 5
/** Most picks one player can have in a single cup, so the board rewards judgement and not volume. */
export const MAX_ENTRIES_PER_CUP = 40
/** Picks close this long before kickoff - a margin for clock drift and late feed updates. */
export const CLOSE_BEFORE_KICKOFF_MS = 2 * 60 * 1000

// The labels a match-result bet goes by: the feed's own "1X2", and what people type or a slip says (the same set
// betEvaluation.js settles as a match result).
const MATCH_RESULT_MARKET = /^(1x2|match result|full[ -]?time result|match odds|match betting|match winner|money ?line)$/i

/** @param {string} key */
export function cupByKey(key) {
  return CUPS.find((c) => c.key === key) ?? null
}

/** Has the cup's window been announced as running or upcoming (i.e. could someone still enter)? @param {*} cup @param {number} [now] */
export function cupIsOpen(cup, now = Date.now()) {
  return Boolean(cup) && new Date(cup.endsAt).getTime() > now
}

/**
 * Check one leg of a logged bet against the trusted fixture list and, if it stands up, return the cup entry the
 * server should record. Only football match-result (1X2) picks are priced for now, because that's the market the
 * feed prices cleanly (see src/lib/footballOddsShape.js); everything else is reported as not counting.
 *
 * @param {{event?: string, market?: string, selection?: string, eventId?: string|null, sport?: string}} leg
 * @param {any[]} fixtures the odds feed's fixture list ({id, homeTeam, awayTeam, kickoff, markets})
 * @param {{startsAt: string, endsAt: string}} cup
 * @param {number} [now]
 * @returns {{ok: true, entry: {fixtureId: string, event: string, kickoff: string, market: string, selection: string, price: number}} | {ok: false, reason: string}}
 */
export function verifyCupLeg(leg, fixtures, cup, now = Date.now()) {
  if ((leg.sport ?? 'football') !== 'football') return { ok: false, reason: 'Only football counts in this cup.' }
  if (!MATCH_RESULT_MARKET.test(String(leg.market ?? '').trim())) return { ok: false, reason: 'Only match-result (1X2) picks count so far.' }

  const fixture = findFixture(leg, fixtures)
  if (!fixture) return { ok: false, reason: "We couldn't match that game to a fixture we have prices for." }

  const kickoff = new Date(fixture.kickoff).getTime()
  if (!Number.isFinite(kickoff)) return { ok: false, reason: "We don't have a kickoff time for that game." }
  if (kickoff - CLOSE_BEFORE_KICKOFF_MS <= now) return { ok: false, reason: 'That game has already started - picks close before kickoff.' }
  if (kickoff < new Date(cup.startsAt).getTime() || kickoff > new Date(cup.endsAt).getTime()) {
    return { ok: false, reason: "That game isn't inside this cup's dates." }
  }

  const outcomeName = resolveOutcome(leg.selection, fixture)
  if (!outcomeName) return { ok: false, reason: "We couldn't tell which result you picked." }

  const outcome = fixture.markets?.find((/** @type {any} */ m) => m.key === 'h2h')?.outcomes?.find((/** @type {any} */ o) => o.name === outcomeName)
  const price = Number(outcome?.bestOdds?.decimal)
  if (!Number.isFinite(price) || price <= 1) return { ok: false, reason: "We don't have a price for that pick." }

  return {
    ok: true,
    entry: {
      fixtureId: String(fixture.id),
      event: `${fixture.homeTeam} v ${fixture.awayTeam}`,
      kickoff: new Date(kickoff).toISOString(),
      market: '1X2',
      // Stored the way settlement expects a 1X2 selection: the team's name, or "Draw".
      selection: outcomeName === 'Home' ? fixture.homeTeam : outcomeName === 'Away' ? fixture.awayTeam : 'Draw',
      price: Math.round(price * 100) / 100
    }
  }
}

/** @param {{event?: string, eventId?: string|null}} leg @param {any[]} fixtures */
function findFixture(leg, fixtures) {
  if (leg.eventId) {
    const byId = fixtures.find((f) => String(f.id) === String(leg.eventId))
    if (byId) return byId
  }
  // A scanned slip has no feed id: match on both team names, in either order.
  const [a, b] = String(leg.event ?? '').split(/\s+(?:v|vs|vs\.|-)\s+/i)
  if (!a || !b) return null
  const hits = fixtures.filter(
    (f) => (teamsMatch(a, f.homeTeam) && teamsMatch(b, f.awayTeam)) || (teamsMatch(a, f.awayTeam) && teamsMatch(b, f.homeTeam))
  )
  // Ambiguous (two fixtures could be it) is as bad as unknown: don't guess.
  return hits.length === 1 ? hits[0] : null
}

/** @param {string|undefined} selection @param {any} fixture @returns {'Home'|'Away'|'Draw'|null} */
function resolveOutcome(selection, fixture) {
  const s = String(selection ?? '').replace(/\s+(to win|win)$/i, '').trim()
  if (/^draw$/i.test(s)) return 'Draw'
  const home = teamsMatch(s, fixture.homeTeam)
  const away = teamsMatch(s, fixture.awayTeam)
  if (home === away) return null // matches both, or neither
  return home ? 'Home' : 'Away'
}

/** Points for one settled pick at a flat 1-unit stake: a win returns (price - 1), a loss costs 1, a void is 0. */
export function pickPoints(/** @type {{status: string, price: number}} */ e) {
  if (e.status === 'won') return Math.round((e.price - 1) * 100) / 100
  if (e.status === 'lost') return -1
  return 0
}

/**
 * Rank the board. Ranked by ROI (points per settled pick), not raw points, so a player who made 40 picks can't
 * win on volume alone; nobody appears at the top until they have MIN_SETTLED_FOR_BOARD settled picks, but everyone
 * is listed so you can see where you stand.
 * @param {Array<{userId: string, status: string, price: number}>} entries
 * @param {Record<string, string>} names user id -> display name
 */
export function computeCupBoard(entries, names) {
  /** @type {Map<string, {userId: string, name: string, picks: number, settled: number, won: number, points: number}>} */
  const byUser = new Map()
  for (const e of entries) {
    const row = byUser.get(e.userId) ?? { userId: e.userId, name: names[e.userId] ?? 'Player', picks: 0, settled: 0, won: 0, points: 0 }
    row.picks += 1
    if (e.status === 'won' || e.status === 'lost') {
      row.settled += 1
      if (e.status === 'won') row.won += 1
    }
    row.points = Math.round((row.points + pickPoints(e)) * 100) / 100
    byUser.set(e.userId, row)
  }
  const rows = [...byUser.values()].map((r) => ({
    ...r,
    roi: r.settled ? Math.round((r.points / r.settled) * 1000) / 1000 : 0,
    qualified: r.settled >= MIN_SETTLED_FOR_BOARD
  }))
  rows.sort((a, b) => Number(b.qualified) - Number(a.qualified) || b.roi - a.roi || b.points - a.points || b.settled - a.settled)
  return rows
}
