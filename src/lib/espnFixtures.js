// @ts-check
// Upcoming football games from ESPN's free, keyless scoreboard, shaped like the odds list's fixtures. This is the
// safety net for when The Odds API's 500 free credits are spent: the game list stays real - real teams, real
// kickoffs - instead of falling back to invented sample fixtures. ESPN also carries ONE bookmaker's prices
// (DraftKings, American format) on most games; those become the 1X2 and over/under 2.5 markets, labelled with the
// bookmaker's real name and with NO link (DraftKings is a US book - a UK friend can't use it, so we never send
// anyone there). A game with no prices keeps markets: [] and the picker offers "enter your own odds".
// Pure, no I/O, so the Netlify function and the tests share it. ESPN is unofficial: anything odd = skip it.

/** The leagues the odds feed covers, as ESPN's league slugs. `competition` matches The Odds API's sport_title. */
export const ESPN_FOOTBALL_LEAGUES = [
  { slug: 'eng.1', competition: 'EPL', sportKey: 'soccer_epl' },
  { slug: 'eng.2', competition: 'Championship', sportKey: 'soccer_efl_champ' },
  { slug: 'sco.1', competition: 'Premiership', sportKey: 'soccer_scotland_premiership' },
  { slug: 'uefa.champions', competition: 'UEFA Champions League', sportKey: 'soccer_uefa_champs_league' },
  { slug: 'usa.1', competition: 'MLS', sportKey: 'soccer_usa_mls' }
]

/** American odds ("+125", "-115", 125) to decimal, or null when it isn't a usable price. @param {unknown} v */
export function americanToDecimal(v) {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim().replace(/^\+/, ''))
  if (!Number.isFinite(n) || n === 0 || Math.abs(n) < 100) return null
  const d = n > 0 ? 1 + n / 100 : 1 + 100 / -n
  return Math.round(d * 100) / 100
}

/** @param {string} name @param {string|null} team @param {string} bookmaker @param {number|null} decimal */
function outcome(name, team, bookmaker, decimal) {
  if (!decimal) return null
  const price = { bookmaker, decimal }
  return { name, team, allOdds: [price], bestOdds: price }
}

/**
 * The 1X2 and over/under 2.5 markets from a game's first ESPN price block, in the odds feed's shape.
 * @param {any} comp @param {string} homeTeam @param {string} awayTeam
 * @returns {any[]}
 */
function marketsFrom(comp, homeTeam, awayTeam) {
  const block = (comp.odds ?? []).find((/** @type {any} */ o) => o?.moneyline && o?.provider?.name)
  if (!block) return []
  const bookmaker = String(block.provider.name)
  const ml = block.moneyline
  const price = (/** @type {any} */ side) => americanToDecimal(side?.close?.odds ?? side?.open?.odds)
  const result = [outcome('Home', homeTeam, bookmaker, price(ml.home)), outcome('Draw', null, bookmaker, price(ml.draw)), outcome('Away', awayTeam, bookmaker, price(ml.away))]
  const markets = []
  // All three results or none: a 1X2 with a missing leg would let someone back two of three and call it a market.
  if (result.every(Boolean)) markets.push({ key: 'h2h', label: '1X2', outcomes: result })
  // The feed's total market is fixed at 2.5 goals, so only that line is carried over.
  if (Number(block.overUnder) === 2.5) {
    const total = [outcome('Over', null, bookmaker, price(block.total?.over)), outcome('Under', null, bookmaker, price(block.total?.under))]
    if (total.every(Boolean)) markets.push({ key: 'totals', label: 'Over/Under 2.5 Goals', outcomes: total })
  }
  return markets
}

/**
 * @param {any} json one league's scoreboard response
 * @param {{competition: string, sportKey: string}} league
 * @param {number} [now] only games that haven't kicked off are kept
 * @returns {any[]}
 */
export function normalizeUpcoming(json, league, now = Date.now()) {
  const events = Array.isArray(json?.events) ? json.events : []
  /** @type {any[]} */
  const out = []
  for (const event of events) {
    try {
      const comp = event.competitions?.[0]
      const state = comp?.status?.type?.state ?? event.status?.type?.state
      if (!comp || state !== 'pre') continue
      const home = comp.competitors?.find((/** @type {any} */ c) => c.homeAway === 'home')
      const away = comp.competitors?.find((/** @type {any} */ c) => c.homeAway === 'away')
      const homeTeam = home?.team?.displayName
      const awayTeam = away?.team?.displayName
      const kickoff = new Date(event.date ?? comp.date).getTime()
      if (!homeTeam || !awayTeam || !Number.isFinite(kickoff) || kickoff <= now) continue
      out.push({
        id: `espn-${event.id}`,
        competition: league.competition,
        sportKey: league.sportKey,
        homeTeam,
        awayTeam,
        kickoff: new Date(kickoff).toISOString(),
        status: 'scheduled',
        markets: marketsFrom(comp, homeTeam, awayTeam)
      })
    } catch {
      // One odd event must not cost the rest of the league's list.
    }
  }
  return out
}

/** @param {any[][]} lists per-league results @returns {any[]} soonest first, same game never listed twice */
export function mergeUpcoming(lists) {
  const seen = new Set()
  return lists
    .flat()
    .filter((f) => (seen.has(f.id) ? false : seen.add(f.id)))
    .sort((a, b) => new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime())
}
