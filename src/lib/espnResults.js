// @ts-check
// Free results from ESPN's public scoreboard feed, normalised into the same `{homeTeam, awayTeam, scores}` game
// shape the Odds API side produces - plus the extras that let bets a final score alone can't settle be settled
// anyway: corners, cards and goalscorers with their minutes (football), and how a fight ended (UFC).
//
// Pure and I/O-free (netlify/functions/espn-results.js does the fetching and caching) so it can be tested against
// real feed payloads and shared by the client and the scheduled settler.
//
// Why ESPN: no key and no per-request credit, so a bet can be checked as often as it needs to be. It's an
// unofficial endpoint, so everything here fails soft - an unexpected shape yields no game (the bet then falls
// back to The Odds API, or stays pending), never a wrong result.

/** Internal sport -> ESPN `sports/<path>` for the sports it covers. */
export const ESPN_PATHS = {
  football: 'soccer/all',
  ufc: 'mma/ufc',
  basketball: 'basketball/nba',
  hockey: 'hockey/nhl',
  baseball: 'baseball/mlb',
  nfl: 'football/nfl'
}

export const espnCovers = (/** @type {string|undefined|null} */ sport) => Boolean(sport && sport in ESPN_PATHS)

/** @param {number} ms @returns {string} YYYYMMDD in UTC, the format the scoreboard's `dates` param takes */
export function espnDateKey(ms) {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`
}

const DAY = 24 * 60 * 60 * 1000
/** How far back a bet is still checked against ESPN - generous, since a date lookup costs nothing. */
export const ESPN_LOOKBACK_DAYS = 21

/**
 * The scoreboard days worth fetching per ESPN sport for a set of open bets. A game is listed under the day it
 * started (in US time for US sports), so each leg's day is padded by one either side.
 * @param {Array<{createdAt?: string|null, created_at?: string|null, sport?: string, selections?: any[]|null}>} entries
 * @param {number} [now]
 * @returns {Record<string, string[]>}
 */
export function espnNeeds(entries, now = Date.now()) {
  /** @type {Record<string, Set<string>>} */
  const out = {}
  for (const entry of entries) {
    const createdRaw = entry.created_at ?? entry.createdAt
    const created = createdRaw ? new Date(createdRaw).getTime() : NaN
    for (const leg of entry.selections ?? []) {
      const sport = leg.sport ?? entry.sport
      if (!espnCovers(sport)) continue
      const kick = leg.kickoff ? new Date(leg.kickoff).getTime() : NaN
      const anchor = Number.isFinite(kick) ? kick : created
      if (!Number.isFinite(anchor) || now - anchor > ESPN_LOOKBACK_DAYS * DAY) continue
      const set = (out[sport] ??= new Set())
      for (const offset of [-1, 0, 1]) {
        const t = anchor + offset * DAY
        if (t <= now + DAY) set.add(espnDateKey(t))
      }
    }
  }
  return Object.fromEntries(Object.entries(out).map(([sport, set]) => [sport, [...set].sort()]))
}

/** "45'+2'" -> 1, "60'" -> 2, "105'" -> 3 (extra time). Anything unreadable -> null. */
export function halfOfMinute(/** @type {string|undefined} */ display) {
  const m = String(display ?? '').match(/^(\d+)'/)
  if (!m) return null
  const base = Number(m[1])
  return base <= 45 ? 1 : base <= 90 ? 2 : 3
}

/** @param {any} c a scoreboard competitor */
const teamName = (c) => c?.team?.displayName ?? c?.athlete?.displayName ?? null

/**
 * One football match -> a game with `stats`. Null when it isn't finished (the settler only ever wants results).
 * @param {any} event
 */
function normalizeFootball(event) {
  const comp = event.competitions?.[0]
  const status = comp?.status?.type ?? event.status?.type
  if (!comp || !status?.completed) return null
  const home = comp.competitors?.find((/** @type {any} */ c) => c.homeAway === 'home')
  const away = comp.competitors?.find((/** @type {any} */ c) => c.homeAway === 'away')
  if (!home || !away) return null
  const homeScore = Number(home.score)
  const awayScore = Number(away.score)
  if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) return null

  const sideOfTeamId = (/** @type {any} */ id) => (String(id) === String(home.team?.id) ? 'home' : String(id) === String(away.team?.id) ? 'away' : null)
  const stat = (/** @type {any} */ c, /** @type {string} */ name) => {
    const s = (c.statistics ?? []).find((/** @type {any} */ x) => x.name === name)
    const n = s ? Number(s.value ?? s.displayValue) : NaN
    return Number.isFinite(n) ? n : null
  }
  const hc = stat(home, 'wonCorners')
  const ac = stat(away, 'wonCorners')

  const goals = []
  const cards = []
  for (const d of comp.details ?? []) {
    const side = sideOfTeamId(d.team?.id)
    const player = d.athletesInvolved?.[0]?.displayName ?? null
    const half = halfOfMinute(d.clock?.displayValue)
    if (d.scoringPlay) goals.push({ player, side, half, minute: d.clock?.displayValue ?? '', ownGoal: Boolean(d.ownGoal), penalty: Boolean(d.penaltyKick) })
    else if (d.yellowCard || d.redCard) cards.push({ player, side, red: Boolean(d.redCard) })
  }

  return {
    source: 'espn',
    id: String(event.id),
    homeTeam: teamName(home),
    awayTeam: teamName(away),
    scores: [
      { name: teamName(home), score: homeScore },
      { name: teamName(away), score: awayScore }
    ],
    // A knockout settled in extra time/penalties: the printed score isn't the 90-minute one most markets use.
    extraTime: /AET|PEN/i.test(String(status.name)),
    stats: {
      corners: hc !== null && ac !== null ? { home: hc, away: ac } : null,
      goals,
      cards
    }
  }
}

/** One finished UFC bout -> a game whose "score" is 1 for the winner, 0 for the loser. */
function normalizeFight(/** @type {any} */ comp) {
  const status = comp.status?.type
  if (!status?.completed) return null
  const [a, b] = [...(comp.competitors ?? [])].sort((x, y) => Number(x.order) - Number(y.order))
  if (!a || !b || !a.athlete?.displayName || !b.athlete?.displayName) return null
  // No winner flagged on either side = a draw or a no-contest: don't guess which.
  const winner = a.winner ? a : b.winner ? b : null
  const types = new Set((comp.details ?? []).map((/** @type {any} */ d) => d.type?.text))
  const decision = types.has('Unofficial Winner Decision')
  const scheduled = Number(comp.format?.regulation?.periods) || null
  return {
    source: 'espn',
    id: String(comp.id),
    individual: true,
    homeTeam: a.athlete.displayName,
    awayTeam: b.athlete.displayName,
    scores: winner
      ? [
          { name: a.athlete.displayName, score: winner === a ? 1 : 0 },
          { name: b.athlete.displayName, score: winner === b ? 1 : 0 }
        ]
      : [],
    fight: {
      winner: winner ? winner.athlete.displayName : null,
      decision,
      // The round the fight ended in; a decision went the scheduled distance.
      round: decision ? scheduled : Number(comp.status?.period) || null,
      scheduledRounds: scheduled,
      // Rounds fought, in rounds, for "Over 2.5 rounds" bets: whole rounds before the last plus the clock in it (5-minute
      // rounds; the clock counts up - a decision reads 5:00 in its final round).
      elapsedRounds: decision && scheduled ? scheduled : Number.isFinite(Number(comp.status?.clock)) && Number(comp.status?.period) ? Number(comp.status.period) - 1 + Number(comp.status.clock) / 300 : null
    }
  }
}

/** Team sports with nothing beyond a final score (NBA, NHL, MLB, NFL). */
function normalizeTeamGame(/** @type {any} */ event) {
  const comp = event.competitions?.[0]
  if (!comp?.status?.type?.completed) return null
  const home = comp.competitors?.find((/** @type {any} */ c) => c.homeAway === 'home')
  const away = comp.competitors?.find((/** @type {any} */ c) => c.homeAway === 'away')
  const hs = Number(home?.score)
  const as = Number(away?.score)
  if (!home || !away || !Number.isFinite(hs) || !Number.isFinite(as)) return null
  return {
    source: 'espn',
    id: String(event.id),
    homeTeam: home.team?.displayName ?? null,
    awayTeam: away.team?.displayName ?? null,
    scores: [
      { name: home.team?.displayName, score: hs },
      { name: away.team?.displayName, score: as }
    ]
  }
}

/**
 * Markets that need more than the scoreboard carries (shots, fouls, assists, goalkeeper saves, offsides): a football
 * bet whose text mentions one of these makes the settler ask for that match's detail too. Deliberately broad - the
 * evaluator says 'undetermined' for what it can't read - but it keeps the extra requests to bets that need them.
 * @param {{market?: string, selection?: string}} leg
 */
export function needsMatchDetail(leg) {
  return /\b(shots?|fouls?|fouled|offsides?|saves?|assists?|goalkeeper)\b/i.test(`${leg.market ?? ''} ${leg.selection ?? ''}`)
}

const num = (/** @type {any} */ v) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * One match's detail (ESPN's summary feed) -> team totals and one row per player who was in the squad:
 *   { id, teamStats: {home, away}, players: [{name, side, appeared, shots, shotsOnTarget, goals, assists,
 *     foulsCommitted, foulsSuffered, saves, yellow, red}] }
 * Null when the shape isn't what we expect, so a changed feed means "can't check" - never a wrong answer.
 * @param {any} json
 * @param {string} [id] the ESPN event id this was fetched for
 */
export function normalizeSummary(json, id) {
  try {
    const boxTeams = json?.boxscore?.teams
    const rosters = json?.rosters
    if (!Array.isArray(boxTeams) || boxTeams.length !== 2 || !Array.isArray(rosters)) return null
    const sideOf = (/** @type {any} */ x) => (x?.homeAway === 'home' ? 'home' : x?.homeAway === 'away' ? 'away' : null)
    /** @type {Record<string, any>} */
    const teamStats = {}
    for (const t of boxTeams) {
      const side = sideOf(t)
      if (!side) return null
      const get = (/** @type {string} */ name) => num((t.statistics ?? []).find((/** @type {any} */ s) => s.name === name)?.displayValue)
      teamStats[side] = {
        shots: get('totalShots'),
        shotsOnTarget: get('shotsOnTarget'),
        fouls: get('foulsCommitted'),
        offsides: get('offsides'),
        corners: get('wonCorners'),
        saves: get('saves'),
        yellow: get('yellowCards'),
        red: get('redCards')
      }
    }
    if (!teamStats.home || !teamStats.away) return null
    /** @type {any[]} */
    const players = []
    for (const r of rosters) {
      const side = sideOf(r)
      if (!side) continue
      for (const e of r.roster ?? []) {
        const name = e.athlete?.displayName
        if (!name) continue
        const get = (/** @type {string} */ k) => num((e.stats ?? []).find((/** @type {any} */ s) => s.name === k)?.displayValue)
        players.push({
          name,
          side,
          appeared: get('appearances') > 0,
          shots: get('totalShots'),
          shotsOnTarget: get('shotsOnTarget'),
          goals: get('totalGoals'),
          assists: get('goalAssists'),
          foulsCommitted: get('foulsCommitted'),
          foulsSuffered: get('foulsSuffered'),
          saves: get('saves'),
          yellow: get('yellowCards'),
          red: get('redCards')
        })
      }
    }
    // A summary with nobody on the team sheets is a feed hiccup, not a match where nothing happened.
    if (!players.length) return null
    return { id: id ?? null, teamStats, players }
  } catch {
    return null
  }
}

/**
 * A scoreboard response -> the finished games on it.
 * @param {any} json
 * @param {string} sport an ESPN_PATHS key
 * @returns {any[]}
 */
export function normalizeScoreboard(json, sport) {
  const events = Array.isArray(json?.events) ? json.events : []
  /** @type {any[]} */
  const out = []
  for (const event of events) {
    try {
      if (sport === 'ufc') {
        for (const comp of event.competitions ?? []) {
          const g = normalizeFight(comp)
          if (g) out.push(g)
        }
      } else {
        const g = sport === 'football' ? normalizeFootball(event) : normalizeTeamGame(event)
        if (g && g.homeTeam && g.awayTeam) out.push(g)
      }
    } catch {
      // One odd event must not cost the rest of the day's results.
    }
  }
  return out
}
