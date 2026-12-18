// @ts-check
// Fetch-and-evaluate for open bets, shared by src/lib/settlement.js (someone opened the app) and
// netlify/functions/auto-settle.js (the scheduled run), so the two can't disagree about WHERE a result comes from
// any more than they can about what it means (that's betEvaluation.js).
//
// Order of preference, cheapest first:
//   1. ESPN's free scoreboard (src/lib/espnResults.js): no credits, any past day, and it carries corners, cards,
//      scorers and fight results as well as the score.
//   2. The Odds API / SportsGameOdds, only for a leg ESPN couldn't help with - a sport it doesn't cover, or a game
//      it couldn't find - and only inside the Odds API's own 3-day window. That keeps the 500 free credits a month
//      for what only it can do (a bet whose game ESPN lacks), instead of spending them on every football bet.
import { espnNeeds, needsMatchDetail } from './espnResults.js'
import { evaluateEntryDetailed, findGame, resolveSettlement } from './betEvaluation.js'
import { apiKeysForSport, sgoEventIdForLeg } from './sportsConfig.js'
import { worthCheckingScores } from './settleWindow.js'

/** @param {string} url @returns {Promise<any[]>} */
async function getJson(url) {
  try {
    const res = await fetch(url)
    if (!res.ok) return []
    const body = await res.json()
    return Array.isArray(body) ? body : []
  } catch {
    return []
  }
}

/**
 * @typedef {{selections: any[], sport?: string, created_at?: string|null, createdAt?: string|null}} OpenBet
 */

/**
 * Works out which open bets can be settled right now.
 * @template {OpenBet} T
 * @param {T[]} entries open bets (already filtered with worthCheckingResults)
 * @param {{base?: string}} [opts] `base` prefixes /api paths - empty in the browser, the site URL from a scheduled function
 * @returns {Promise<Array<{entry: T, detailed: {status: string|null, outcomes: string[]}, resolved: NonNullable<ReturnType<typeof resolveSettlement>>}>>}
 */
export async function settleOpenEntries(entries, { base = '' } = {}) {
  if (!entries.length) return []

  // 1. ESPN (+ racing, which has its own results feed).
  const needs = espnNeeds(entries)
  const needsRacing = entries.some((e) => e.selections.some((l) => l.sport === 'racing'))
  const [espnLists, raceResults] = await Promise.all([
    Promise.all(Object.entries(needs).map(([sport, dates]) => getJson(`${base}/api/espn-results?sport=${sport}&dates=${dates.join(',')}`))),
    needsRacing ? getJson(`${base}/api/racing-results`) : Promise.resolve([])
  ])
  const espnGames = espnLists.flat()

  // Shots, fouls, assists and saves aren't on the scoreboard: for the matches a bet needs them from, fetch the match
  // detail (free, cached per match) and hang it on the game for betEvaluation. Anything that doesn't come back leaves
  // the game without it, and those markets then say 'undetermined' rather than guess.
  const detailIds = new Set()
  for (const entry of entries) {
    for (const leg of entry.selections) {
      if (leg.sport && leg.sport !== 'football') continue
      if (!needsMatchDetail(leg)) continue
      const g = findGame(leg, espnGames)
      if (g?.source === 'espn' && g.id && !g.individual) detailIds.add(String(g.id))
    }
  }
  if (detailIds.size) {
    const details = await getJson(`${base}/api/espn-results?sport=football&detail=${[...detailIds].join(',')}`)
    for (const d of details) {
      const g = espnGames.find((x) => String(x.id) === String(d.id))
      if (g && d.teamStats && Array.isArray(d.players)) g.stats = { ...(g.stats ?? {}), teamStats: d.teamStats, players: d.players }
    }
  }

  const evaluate = (/** @type {T} */ entry, /** @type {any[]} */ games) => {
    const detailed = evaluateEntryDetailed(/** @type {any} */ (entry), games, raceResults)
    return { detailed, resolved: resolveSettlement(/** @type {any} */ (entry), detailed) }
  }

  /** @type {Array<{entry: T, detailed: any, resolved: any}>} */
  const done = []
  /** @type {T[]} */
  let pending = []
  for (const entry of entries) {
    const r = evaluate(entry, espnGames)
    if (r.resolved) done.push({ entry, ...r })
    else pending.push(entry)
  }

  // 2. The Odds API / SportsGameOdds for what ESPN couldn't place.
  const keys = new Set()
  const sgoIds = new Set()
  for (const entry of pending) {
    if (!worthCheckingScores(/** @type {any} */ (entry))) continue
    for (const leg of entry.selections) {
      if (leg.sport === 'racing') continue
      // ESPN found this game but not an answer (a KO-vs-submission bet, say): the other providers can't do better.
      if (findGame(leg, espnGames)) continue
      for (const key of apiKeysForSport(leg.sport ?? entry.sport)) keys.add(key)
      const id = sgoEventIdForLeg(leg)
      if (id) sgoIds.add(id)
    }
  }
  if (keys.size || sgoIds.size) {
    const params = new URLSearchParams()
    if (keys.size) params.set('keys', [...keys].join(','))
    if (sgoIds.size) params.set('sgoIds', [...sgoIds].join(','))
    const oddsGames = await getJson(`${base}/api/scores?${params}`)
    const games = [...espnGames, ...oddsGames]
    const still = []
    for (const entry of pending) {
      const r = evaluate(entry, games)
      if (r.resolved) done.push({ entry, ...r })
      else still.push(entry)
    }
    pending = still
  }
  return done
}
