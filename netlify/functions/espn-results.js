// Finished results from ESPN's public scoreboard feed, for bet settlement. No key and no per-request credit, so
// unlike The Odds API (500 credits/month) a bet can be checked as often as it needs to be, and it carries what a
// final score can't: corners, cards, goalscorers, and how a fight ended. See src/lib/espnResults.js for the shape.
//
//   GET /api/espn-results?sport=football&dates=20261211,20261212  ->  [{homeTeam, awayTeam, scores, stats?, fight?}]
//
// An unofficial endpoint, so every failure degrades to "no games" - settlement then falls back to The Odds API
// or leaves the bet for later, it never errors and never guesses. Finished days are cached for hours (they can't
// change); today's for a few minutes.
import { cacheGet, cacheSet } from '../../src/lib/apiCache.js'
import { ESPN_PATHS, espnDateKey, normalizeScoreboard, normalizeSummary } from '../../src/lib/espnResults.js'
import { durableGet, durableSet } from './_scoresCache.js'

const BASE = 'https://site.api.espn.com/apis/site/v2/sports'
const TODAY_TTL = 5 * 60 * 1000
const PAST_TTL = 6 * 60 * 60 * 1000
const MAX_DATES = 8

async function gamesForDay(sport, date) {
  const ck = `espn-${sport}-${date}`
  const cached = cacheGet(ck)
  if (cached) return cached
  const ttl = date >= espnDateKey(Date.now() - 24 * 60 * 60 * 1000) ? TODAY_TTL : PAST_TTL
  const durable = await durableGet(ck)
  if (durable) {
    cacheSet(ck, durable, ttl)
    return durable
  }
  // `limit` because the all-leagues football board is cut short by default on a big Saturday.
  const res = await fetch(`${BASE}/${ESPN_PATHS[sport]}/scoreboard?dates=${date}&limit=400`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Slipmates)' } })
  if (!res.ok) throw new Error(`espn ${sport} ${date}: ${res.status}`)
  const games = normalizeScoreboard(await res.json(), sport)
  cacheSet(ck, games, ttl)
  await durableSet(ck, games, ttl)
  return games
}

// One finished match's detail (team shots/fouls/saves, and a row per player) for the markets the scoreboard can't
// settle. A finished match never changes, so it's cached for hours like a past day; a failure is "no detail" and the
// bet simply stays unsettled for the next run.
const MAX_DETAIL = 12
async function detailForEvent(id) {
  const ck = `espn-detail-${id}`
  const cached = cacheGet(ck)
  if (cached) return cached
  const durable = await durableGet(ck)
  if (durable) {
    cacheSet(ck, durable, PAST_TTL)
    return durable
  }
  const res = await fetch(`${BASE}/${ESPN_PATHS.football}/summary?event=${id}`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Slipmates)' } })
  if (!res.ok) throw new Error(`espn detail ${id}: ${res.status}`)
  const detail = normalizeSummary(await res.json(), id)
  if (!detail) throw new Error(`espn detail ${id}: unexpected shape`)
  cacheSet(ck, detail, PAST_TTL)
  await durableSet(ck, detail, PAST_TTL)
  return detail
}

export default async (req) => {
  const url = new URL(req.url)
  const sport = url.searchParams.get('sport') ?? ''
  const detailIds = (url.searchParams.get('detail') ?? '')
    .split(',')
    .filter((d) => /^\d{5,12}$/.test(d))
    .slice(0, MAX_DETAIL)
  if (sport === 'football' && detailIds.length) {
    const found = await Promise.allSettled(detailIds.map(detailForEvent))
    const failed = found.filter((r) => r.status === 'rejected')
    if (failed.length) console.error('espn-results detail:', failed.map((r) => r.reason?.message).join('; '))
    const details = found.filter((r) => r.status === 'fulfilled').map((r) => r.value)
    return new Response(JSON.stringify(details), { status: 200, headers: { 'content-type': 'application/json', 'x-data-source': 'espn' } })
  }
  const dates = (url.searchParams.get('dates') ?? '')
    .split(',')
    .filter((d) => /^\d{8}$/.test(d))
    .slice(0, MAX_DATES)
  const headers = { 'content-type': 'application/json', 'x-data-source': 'espn' }
  if (!(sport in ESPN_PATHS) || !dates.length) return new Response('[]', { status: 200, headers })

  const settled = await Promise.allSettled(dates.map((d) => gamesForDay(sport, d)))
  const failed = settled.filter((r) => r.status === 'rejected')
  if (failed.length) console.error('espn-results:', failed.map((r) => r.reason?.message).join('; '))
  const seen = new Set()
  const games = settled
    .filter((r) => r.status === 'fulfilled')
    .flatMap((r) => r.value)
    .filter((g) => (seen.has(g.id) ? false : seen.add(g.id)))
  return new Response(JSON.stringify(games), { status: 200, headers })
}
