// Fetches the next week of games for the odds feed's leagues from ESPN's free scoreboard (see
// src/lib/espnFixtures.js for why). ESPN's scoreboard takes one day at a time (a date range is a 400), so it's one
// small request per league per day, run in parallel and cached 2 hours in memory AND in the shared scores_cache -
// at most ~35 requests every two hours across all users, only while the Odds API has nothing to give us.
// Every failure is "no games" - this is a fallback, it must never throw.
import { cacheGet, cacheSet } from '../../src/lib/apiCache.js'
import { espnDateKey } from '../../src/lib/espnResults.js'
import { ESPN_FOOTBALL_LEAGUES, normalizeUpcoming, mergeUpcoming } from '../../src/lib/espnFixtures.js'
import { durableGet, durableSet } from './_scoresCache.js'

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer'
const TTL = 2 * 60 * 60 * 1000
const DAYS_AHEAD = 7
const DAY = 24 * 60 * 60 * 1000

async function leagueDay(league, date) {
  const now = Date.now()
  const ck = `espn-fixtures-${league.slug}-${date}`
  const cached = cacheGet(ck) ?? (await durableGet(ck))
  if (cached) {
    cacheSet(ck, cached, TTL)
    // Kickoffs pass while a day sits in cache - re-filter on the way out.
    return cached.filter((f) => new Date(f.kickoff).getTime() > now)
  }
  const res = await fetch(`${BASE}/${league.slug}/scoreboard?dates=${date}&limit=100`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Slipmates)' } })
  if (!res.ok) throw new Error(`espn ${league.slug} ${date}: ${res.status}`)
  const games = normalizeUpcoming(await res.json(), league, now)
  cacheSet(ck, games, TTL)
  await durableSet(ck, games, TTL)
  return games
}

/** @returns {Promise<any[]>} upcoming fixtures with no prices, soonest first; [] when ESPN can't be reached */
export async function fetchEspnFootballFixtures() {
  const now = Date.now()
  const dates = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => espnDateKey(now + i * DAY))
  const results = await Promise.allSettled(ESPN_FOOTBALL_LEAGUES.flatMap((league) => dates.map((date) => leagueDay(league, date))))
  return mergeUpcoming(results.filter((r) => r.status === 'fulfilled').map((r) => r.value))
}
