// @ts-check
import { computeEachWayReturn } from '../utils/eachWay.js'

// Pure score-vs-selection evaluation, no I/O - shared by src/lib/settlement.js
// (client-triggered, on a Tracker visit) and netlify/functions/auto-settle.js
// (scheduled, runs without anyone visiting). Keeping this side-effect-free is
// what lets a Netlify Function import straight from src/lib like the client
// bundle does, instead of maintaining two copies of the same rules.
//
// Team-sport markets (1X2/moneyline, totals, both teams to score, draw no
// bet) are read straight off a final score. Horse racing is evaluated
// against The Racing API's finishing positions instead (see
// evaluateRacingLeg below) - matched by raceId/horseId rather than a team
// name string, since a course name alone isn't a reliable key. Goalscorer
// props, corners/cards and boxing/UFC still can't be determined
// automatically and keep the manual "Mark result" fallback in the UI.

// Club-type tokens and filler that carry no identity - dropped before
// comparing, so "Houston Dynamo FC" and "Houston Dynamo" read as the same club.
const CLUB_TOKENS = new Set(['fc', 'afc', 'cf', 'sc', 'ac', 'cd', 'ec', 'fk', 'sk', 'if', 'bk', 'club', 'the'])
// Unambiguous expansions in a sports context, so a hand-typed or OCR-scanned
// "LA Galaxy" lines up with the feed's "Los Angeles Galaxy".
const NAME_ALIASES = {
  la: 'los angeles',
  ny: 'new york',
  nyc: 'new york',
  sf: 'san francisco',
  dc: 'washington',
  utd: 'united',
  st: 'saint',
  intl: 'international',
  // How bookmaker slips shorten English and European clubs ("Man City", "Spurs", "Wolves", "Nottm Forest").
  man: 'manchester',
  spurs: 'tottenham',
  wolves: 'wolverhampton',
  nottm: 'nottingham',
  psg: 'paris saint germain',
  barca: 'barcelona'
}

function normalizeName(name) {
  const cleaned = String(name ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (!cleaned) return ''
  const tokens = []
  for (const tok of cleaned.split(/\s+/)) {
    if (NAME_ALIASES[tok]) tokens.push(...NAME_ALIASES[tok].split(' '))
    else if (!CLUB_TOKENS.has(tok)) tokens.push(tok)
  }
  return tokens.join(' ')
}

// Two team names refer to the same team when, after normalising, they're equal
// or one's tokens are a subset of the other's ("Dynamo" ⊆ "Houston Dynamo").
// Deliberately tolerant: the exact-string path in findGame already covers the
// common same-provider case, so this only kicks in for near-miss spellings.
export function teamsMatch(a, b) {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const ta = new Set(na.split(' '))
  const tb = new Set(nb.split(' '))
  const subset = (small, big) => small.size > 0 && [...small].every((t) => big.has(t))
  return subset(ta, tb) || subset(tb, ta)
}

export function findGame(leg, games) {
  // Exact first - the common case, since a bet logged from the odds feed and
  // the scores from the same provider spell teams identically.
  const exact = games.find((g) => leg.event === `${g.homeTeam} v ${g.awayTeam}`)
  if (exact) return exact
  // Fall back to tolerant matching for manually-logged / OCR-scanned bets whose
  // team names don't match the results feed exactly. Both teams must match, so
  // a loose per-team match can't accidentally settle against a different game.
  const parts = String(leg.event ?? '').split(' v ')
  if (parts.length !== 2) return undefined
  const [legHome, legAway] = parts
  return games.find(
    (g) =>
      (teamsMatch(g.homeTeam, legHome) && teamsMatch(g.awayTeam, legAway)) ||
      // A bout has no home side: the bookmaker's "A v B" can list the fighters either way round, and spell a first
      // name differently from the results feed ("Christopher" / "Chris").
      (g.individual &&
        ((sameFighter(g.homeTeam, legHome) && sameFighter(g.awayTeam, legAway)) || (sameFighter(g.homeTeam, legAway) && sameFighter(g.awayTeam, legHome))))
  )
}

/** Same fighter: the team-name rule, or the same surname with a compatible first name (Chris ~ Christopher). */
export function sameFighter(a, b) {
  return teamsMatch(a, b) || samePlayer(a, b) || samePlayer(b, a)
}

// Distinct from 'won'/'lost': an each-way leg whose horse placed but didn't
// win. Not a real status the DB accepts (see supabase/schema.sql's check
// constraint) - callers settle it as 'won' with potentialReturn corrected
// down to the place-part payout (src/utils/eachWay.js), the same way
// TrackerPage's manual "Placed (not won)" option already does. bet_posts and
// manual_entries share the same status/potential_return shape, so both
// settle paths apply this the same way regardless of which table the entry
// came from.

// A race that never shows up in results (abandoned meeting, waterlogged
// track, etc.) doesn't get flagged as such anywhere the results endpoint
// exposes - it just silently never appears. Results are published within
// minutes of a race finishing, so once a leg's kickoff is this far in the
// past with still no matching result, an abandoned race is by far the most
// likely explanation - void it rather than leaving it "pending" forever.
const ABANDONED_GRACE_MS = 6 * 60 * 60 * 1000

function evaluateRacingLeg(leg, raceResults) {
  // A leg placed before raceId/horseId were tracked on the leg (or copied
  // through some path that dropped them) can never match a real race -
  // without this guard it would eventually hit the abandoned-race timeout
  // below and get auto-voided regardless of its real outcome. Falling back
  // to manual settling here is the same behaviour this bet already had
  // before auto-settlement for racing existed at all.
  if (!leg.raceId) return 'undetermined'
  const race = raceResults?.find((r) => r.raceId === leg.raceId)
  if (!race) {
    if (leg.kickoff && Date.now() - new Date(leg.kickoff).getTime() > ABANDONED_GRACE_MS) return 'void'
    return 'undetermined'
  }
  const runner = race.runners.find((r) => r.horseId === leg.horseId) ?? race.runners.find((r) => r.name === leg.selection)
  // The race has a confirmed result but this horse isn't among the
  // finishers - a withdrawn/non-runner, not missing data (results only
  // ever lists horses that actually ran, even ones pulled up or fallen).
  // No need to wait this one out like the whole-race case above: the
  // result is already in, so void it now (stake back, standard
  // non-runner-no-bet convention) rather than treating it as pending.
  if (!runner) return 'void'
  if (runner.position === 1) return 'won'
  if (leg.eachWay && runner.position != null && runner.position <= leg.eachWayPlaces) return 'placed'
  return 'lost'
}

// Free-text markets, as typed by hand or read off a bookmaker screenshot ("Match Result" / "Arsenal to win",
// "Double Chance" / "AC Milan And Draw", "Under 3.5 Goals"...) rather than the feed's own labels. Settles only
// what a FINAL SCORE can settle, and is deliberately strict: a wrong automatic result is worse than a bet that
// stays pending for the user to mark, so anything it isn't sure of is 'undetermined', never a guess.
//   -> 'won' | 'lost' | 'void' | 'undetermined', or null when the market isn't a free-text one (the canonical
//      checks in evaluateLeg then run as before).
// Statistics the score can't tell us (corners, cards, shots, halves, scorers, exact scores) are always
// 'undetermined'. This guard also stops "Over 3.5 Corners" being read as a goals total, which the generic
// totals check below would otherwise do.
// Exact, case-sensitive feed labels: "Both Teams to Score" is the feed's, "Both Teams To Score" is someone's typing.
const CANONICAL_MARKET = /^(1X2|Moneyline|Both Teams to Score|Draw No Bet|Spread)$|^Over\/Under [\d.]+$/
const SCORE_BLIND = /\b(corners?|cards?|bookings?|shots?|offsides?|throw[- ]?ins?|fouls?|assists?|scorers?|players?|minutes?|half|halves|1st|2nd|period|quarter|penalt(?:y|ies)|correct score|exact|first goal|last goal|margin|to qualify|handicap)\b/i

function sideOf(name, game) {
  const same = game.individual ? sameFighter : teamsMatch // fighters: Chris ~ Christopher
  const home = same(name, game.homeTeam)
  const away = same(name, game.awayTeam)
  if (home === away) return null // neither, or ambiguous - never guess
  return home ? 'home' : 'away'
}

function evaluateFreeText(leg, game, homeScore, awayScore) {
  const market = String(leg.market ?? '').trim()
  const selection = String(leg.selection ?? '').trim()
  if (!market || CANONICAL_MARKET.test(market)) return null
  const scoreMk = evaluateScoreMarket(leg, game, homeScore, awayScore)
  if (scoreMk) return scoreMk
  const stat = evaluateStatMarket(leg, game, homeScore, awayScore)
  if (stat) return stat
  if (SCORE_BLIND.test(`${market} ${selection}`)) return 'undetermined'
  const m = market.toLowerCase()
  const actual = homeScore > awayScore ? 'home' : awayScore > homeScore ? 'away' : 'draw'
  const btts = homeScore > 0 && awayScore > 0

  // The result of the match: "Match Result" / "Full Time Result" / "Match Odds" / "Money Line"... Selection is the
  // team ("Arsenal", "Arsenal to win") or "Draw".
  if (/^(match result|full[ -]?time result|match odds|match betting|match winner|money ?line|to win|fight winner|bout winner|fight result|fight betting|bout betting|winner)$/.test(m)) {
    const pick = selection.replace(/\s+(to win|win)$/i, '').trim()
    if (/^draw$/i.test(pick)) return actual === 'draw' ? 'won' : 'lost'
    const side = sideOf(pick, game)
    if (!side) return 'undetermined'
    return side === actual ? 'won' : 'lost'
  }

  // Double chance: two of home / draw / away. "AC Milan And Draw", "Arsenal or Draw", "Arsenal or Chelsea".
  if (/^double chance$/.test(m)) {
    const parts = selection.split(/\s+(?:and|or|&)\s+|\s*\/\s*/i).map((x) => x.trim()).filter(Boolean)
    if (parts.length !== 2) return 'undetermined'
    const covered = new Set()
    for (const part of parts) {
      if (/^draw$/i.test(part)) covered.add('draw')
      else {
        const side = sideOf(part, game)
        if (!side) return 'undetermined'
        covered.add(side)
      }
    }
    if (covered.size !== 2) return 'undetermined'
    return covered.has(actual) ? 'won' : 'lost'
  }

  // Both teams to score (any capitalisation / "BTTS"), and "Result & Both Teams to Score" combos.
  if (/^(both teams? to score|btts)$/.test(m)) {
    if (/^yes$/i.test(selection)) return btts ? 'won' : 'lost'
    if (/^no$/i.test(selection)) return btts ? 'lost' : 'won'
    return 'undetermined'
  }
  if (/^(match )?result\s*(&|and)\s*both (teams? )?to score$/.test(m)) {
    const pick = selection.replace(/\s+(to win|win)$/i, '').trim()
    const side = /^draw$/i.test(pick) ? 'draw' : sideOf(pick, game)
    if (!side) return 'undetermined'
    return side === actual && btts ? 'won' : 'lost'
  }

  // Goals totals: "Over/Under 3.5 Goals" / "Total Goals" with "Under 3.5 Goals". A push (exact line) is void.
  if (/^(over\/under [\d.]+ goals|total goals|goals over\/under|total match goals|match goals)$/.test(m)) {
    const pick = selection.match(/^(over|under)\s+([\d.]+)/i) ?? null
    if (!pick) return 'undetermined'
    const line = Number(pick[2])
    const total = homeScore + awayScore
    if (total === line) return 'void'
    const over = total > line
    return (/^over$/i.test(pick[1]) && over) || (/^under$/i.test(pick[1]) && !over) ? 'won' : 'lost'
  }

  if (/^draw no bet$/.test(m)) {
    if (homeScore === awayScore) return 'void'
    const side = sideOf(selection.replace(/\s+(to win|win)$/i, '').trim(), game)
    if (!side) return 'undetermined'
    return side === actual ? 'won' : 'lost'
  }

  // Combos ("Match Odds & Over/Under Goals", "Score Combinations") are two bets in one. Left to fall through, a
  // selection like "Over 2.5 & Arsenal" would be read as a plain goals total further down, so say so here.
  if (/&|\band\b|\bcombo|combination/.test(m)) return 'undetermined'

  return null
}


// --- Markets a final score can't settle: corners, cards, scorers, halves, fights -------------------------------
// These read `game.stats` (football) or `game.fight` (UFC), which only the ESPN feed supplies (src/lib/espnResults.js).
// Each returns 'won' | 'lost' | 'void' | 'undetermined' for a market it recognises - 'undetermined' when the data
// it needs isn't on the game - and null for a market it doesn't, so evaluateFreeText carries on as before.

const overUnder = (/** @type {string} */ selection) => {
  const m = String(selection).match(/\b(over|under)\s*([\d.]+)/i) ?? String(selection).match(/([\d.]+)\s*(over|under)\b/i)
  if (!m) return null
  const [kind, line] = /^(over|under)$/i.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]
  return { over: /^over$/i.test(kind), line: Number(line) }
}

/** Over/Under against a total; an exact hit on a whole line is a push. */
function judgeTotal(/** @type {number} */ total, /** @type {{over: boolean, line: number}} */ pick) {
  if (!Number.isFinite(pick.line)) return 'undetermined'
  if (total === pick.line) return 'void'
  return total > pick.line === pick.over ? 'won' : 'lost'
}

/** Does free text name this team? ("Arsenal Corners", "Total Corners - Arsenal") */
function mentions(/** @type {string} */ text, /** @type {string} */ team) {
  const t = normalizeName(team)
  const hay = new Set(normalizeName(text).split(' '))
  return Boolean(t) && t.split(' ').every((tok) => hay.has(tok))
}

/** Same player? Surname must match; a first name or initial, when given, must agree. */
export function samePlayer(/** @type {string} */ typed, /** @type {string} */ full) {
  const toks = (/** @type {string} */ x) =>
    String(x ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      // Letters that aren't "a letter plus an accent", so NFD leaves them: Ødegaard, Højbjerg, Łukasz, Đurić, Weiß.
      .replace(/[øð]/g, 'o')
      .replace(/æ/g, 'ae')
      .replace(/œ/g, 'oe')
      .replace(/ß/g, 'ss')
      .replace(/[đ]/g, 'd')
      .replace(/ł/g, 'l')
      .replace(/þ/g, 'th')
      .replace(/[^a-z\s-]/g, ' ')
      .replace(/-/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
  const a = toks(typed)
  const b = toks(full)
  if (!a.length || !b.length) return false
  const surname = a[a.length - 1]
  if (surname.length < 2 || !b.includes(surname)) return false
  const first = a.length > 1 ? a[0] : null
  if (!first) return true
  return b.some((t) => t !== surname && (t.startsWith(first) || first.startsWith(t) || (first.length === 1 && t[0] === first)))
}

/** The goals and cards only count as complete when the goals add up to the final score. */
function statsComplete(/** @type {any} */ game, /** @type {number} */ homeScore, /** @type {number} */ awayScore) {
  const goals = game.stats?.goals
  if (!Array.isArray(goals)) return false
  return goals.filter((/** @type {any} */ g) => g.side === 'home').length === homeScore && goals.filter((/** @type {any} */ g) => g.side === 'away').length === awayScore
}

function halfScores(/** @type {any} */ game) {
  const h = { 1: { home: 0, away: 0 }, 2: { home: 0, away: 0 } }
  for (const g of game.stats.goals) if ((g.half === 1 || g.half === 2) && g.side) h[g.half][g.side]++
  return h
}

// --- Markets a score alone settles beyond the plain result: margin, handicap, win to nil, combos ----------------
// These read only the final score (plus corners for a corners handicap), so they need no extra data - they were
// 'undetermined' only because nothing had been written to read them. Each returns 'won' | 'lost' | 'void' |
// 'undetermined' for a market it recognises and null for one it doesn't. Runs BEFORE the stat markets so that
// "Correct Score Combinations" isn't read as a plain correct score (it would take the first score and ignore the rest).

/** "Spurs -1.5" / "Everton (+1)" against two numbers. Half and whole lines only; a whole line landing exactly is void. */
function judgeHandicap(/** @type {string} */ selection, /** @type {any} */ game, /** @type {number} */ homeVal, /** @type {number} */ awayVal) {
  const m = selection.replace(/[()]/g, '').trim().match(/^(.*?)\s*([+-]\s*\d+(?:\.\d+)?)$/)
  if (!m) return 'undetermined'
  const line = Number(m[2].replace(/\s+/g, ''))
  if (!Number.isFinite(line) || (line * 2) % 1 !== 0) return 'undetermined' // quarter lines split the stake
  const side = sideOf(m[1].trim(), game)
  if (!side) return 'undetermined'
  const mine = side === 'home' ? homeVal : awayVal
  const theirs = side === 'home' ? awayVal : homeVal
  const adjusted = mine + line
  if (adjusted === theirs) return 'void'
  return adjusted > theirs ? 'won' : 'lost'
}

function evaluateScoreMarket(/** @type {any} */ leg, /** @type {any} */ game, /** @type {number} */ homeScore, /** @type {number} */ awayScore) {
  if (game.individual) return null
  const market = String(leg.market ?? '').trim()
  const selection = String(leg.selection ?? '').trim()
  const m = market.toLowerCase()
  const actual = homeScore > awayScore ? 'home' : awayScore > homeScore ? 'away' : 'draw'

  // "1-0, 2-0 or 2-1": any of the listed scores wins. (Home-away order, as printed.)
  if (/score combinations?/.test(m) || /correct score.*combination/.test(m)) {
    const scores = [...selection.matchAll(/(\d+)\s*[-:]\s*(\d+)/g)]
    if (!scores.length) return 'undetermined'
    return scores.some((s) => Number(s[1]) === homeScore && Number(s[2]) === awayScore) ? 'won' : 'lost'
  }

  // A corners handicap reads the corner counts; everything else with a stat word is somebody else's.
  if (/corners?/.test(m) && /\bhandicap\b/.test(m) && !/half|1st|2nd/.test(m)) {
    const c = game.stats?.corners
    return c ? judgeHandicap(selection, game, c.home, c.away) : 'undetermined'
  }
  if (/corner|card|booking|shot|foul|offside|save|assist|half|1st|2nd|scorer|player|penalt|minute|qualify/.test(m)) return null

  if (/winning margin|margin of victory/.test(m)) {
    if (/^(score )?draw$/i.test(selection)) return actual === 'draw' ? 'won' : 'lost'
    const parts = selection.match(/^(.*?)\s+(?:to win\s+)?by\s+(\d+)(\+)?\s*(?:goals?)?$/i)
    if (!parts) return 'undetermined'
    const side = sideOf(parts[1].trim(), game)
    if (!side) return 'undetermined'
    if (actual !== side) return 'lost'
    const diff = Math.abs(homeScore - awayScore)
    return (parts[3] ? diff >= Number(parts[2]) : diff === Number(parts[2])) ? 'won' : 'lost'
  }

  if (/\bhandicap\b/.test(m)) return judgeHandicap(selection, game, homeScore, awayScore)

  if (/win to nil/.test(m)) {
    const side = sideOf(selection.replace(/\s+(to win|win)(\s+to nil)?$/i, '').trim(), game)
    if (!side) return 'undetermined'
    const theirs = side === 'home' ? awayScore : homeScore
    return actual === side && theirs === 0 ? 'won' : 'lost'
  }

  // "Match Odds & Over/Under Goals": "Arsenal & Over 2.5". Every part must hold. A goals line landing exactly would
  // void half the bet - rare, and not worth guessing at - so that one stays for a human. (The older "Result & Both
  // Teams to Score" market, whose selection is just the team, is handled in evaluateFreeText.)
  if (/&|\band\b/.test(m) && !/^(match )?result\s*(&|and)\s*both (teams? )?to score$/.test(m)) {
    const parts = selection.split(/\s*&\s*|\s+and\s+/i).map((x) => x.trim()).filter(Boolean)
    if (parts.length < 2) return 'undetermined'
    const btts = homeScore > 0 && awayScore > 0
    const mentionsBtts = /both teams?|btts/.test(m)
    let all = true
    for (const part of parts) {
      const ou = part.match(/^(over|under)\s+(\d+(?:\.\d+)?)$/i)
      if (ou) {
        const line = Number(ou[2])
        const total = homeScore + awayScore
        if (total === line) return 'undetermined'
        all = all && (/^over$/i.test(ou[1]) ? total > line : total < line)
      } else if (/^(yes|no)$/i.test(part) && mentionsBtts) {
        all = all && (/^yes$/i.test(part) ? btts : !btts)
      } else if (/^draw$/i.test(part)) {
        all = all && actual === 'draw'
      } else {
        const side = sideOf(part.replace(/\s+(to win|win)$/i, ''), game)
        if (!side) return 'undetermined'
        all = all && actual === side
      }
    }
    return all ? 'won' : 'lost'
  }
  return null
}

// --- Markets that need the match detail: shots, fouls, assists, goalkeeper saves --------------------------------
// game.stats.teamStats / .players come from ESPN's match summary (espnResults.js normalizeSummary), fetched only for
// bets that ask for them. Without it these say 'undetermined'. A player who didn't get on the pitch voids the bet (the
// usual bookmaker rule for player props) - but only when exactly one squad member matches the name, so a misspelling
// can never void or lose a bet by accident.

/** "Harry Kane 2+" / "Raya Over 2.5" / "Kane" -> { name, atLeast } (or { name, below } for Under). */
function parsePlayerLine(/** @type {string} */ selection) {
  const plus = selection.match(/^(.*?)\s+(\d+)\s*\+$/)
  if (plus) return { name: plus[1].trim(), atLeast: Number(plus[2]) }
  const ou = selection.match(/^(.*?)\s+(over|under)\s+(\d+(?:\.\d+)?)$/i)
  if (ou) return /^over$/i.test(ou[2]) ? { name: ou[1].trim(), atLeast: Math.floor(Number(ou[3])) + 1 } : { name: ou[1].trim(), below: Number(ou[3]) }
  return { name: selection.trim(), atLeast: 1 }
}

function evaluateDetailMarket(/** @type {any} */ leg, /** @type {any} */ game, /** @type {any} */ stats) {
  const market = String(leg.market ?? '')
  const selection = String(leg.selection ?? '').trim()
  const m = market.toLowerCase()
  const kind =
    /goal or card|score or (to be shown a )?card/.test(m) ? 'goal-or-card'
    : /goal or assist|score or assist/.test(m) ? 'goal-or-assist'
    : /goalkeeper saves?|keeper saves?/.test(m) ? 'saves'
    : /foul involvements?/.test(m) ? 'foul-involvements'
    : /commit(s|ted)? a foul|fouls? committed/.test(m) ? 'fouls-committed'
    : /to be fouled|fouls? (won|suffered)/.test(m) ? 'fouls-suffered'
    : /(player to assist|anytime assist|\bassists?\b)/.test(m) && !/shots?/.test(m) ? 'assist'
    : /player.*shots? on target|shots? on target.*player/.test(m) ? 'player-sot'
    : /player.*shots?\b/.test(m) ? 'player-shots'
    : /\b(\d+) or more shots?/.test(m) ? 'team-n-shots'
    : /most shots?/.test(m) ? 'most-shots'
    : /\bshots?\b/.test(m) ? 'team-shots'
    : /offsides?/.test(m) ? 'offsides'
    : null
  if (!kind) return null
  // Anything about a half, or the order things happened in, needs a minute-by-minute record we don't have.
  if (/half|1st|2nd|first|last|race|exact|handicap/.test(m)) return 'undetermined'
  const ts = stats.teamStats
  const players = stats.players
  if (!ts || !Array.isArray(players)) return 'undetermined'
  const teamIn = (/** @type {string} */ t) => {
    const hits = /** @type {const} */ (['home', 'away']).filter((side) => mentions(t, game[side === 'home' ? 'homeTeam' : 'awayTeam']))
    return hits.length === 1 ? hits[0] : null
  }
  // The odds feed says "Bournemouth", ESPN says "AFC Bournemouth": match a bare team name the same fuzzy way the rest of
  // this file does (sideOf), after taking the Over/Under and stat words off the end.
  const teamSide = (/** @type {string} */ t) => {
    const bare = t.replace(/\b(over|under)\b.*$/i, '').replace(/\b(team|shots?|on target|to have|or more|most|total|match)\b/gi, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim()
    return (bare ? sideOf(bare, game) : null) ?? teamIn(t)
  }

  // ---- player markets: find the one squad member, then read a number off them ----
  if (['goal-or-card', 'goal-or-assist', 'saves', 'foul-involvements', 'fouls-committed', 'fouls-suffered', 'assist', 'player-sot', 'player-shots'].includes(kind)) {
    const { name, atLeast, below } = parsePlayerLine(selection)
    if (!name) return 'undetermined'
    const matches = players.filter((/** @type {any} */ p) => samePlayer(name, p.name))
    if (matches.length !== 1) return 'undetermined' // not in the squad list, or ambiguous: never guess
    const p = matches[0]
    if (!p.appeared) return 'void'
    const value =
      kind === 'saves' ? p.saves
      : kind === 'foul-involvements' ? p.foulsCommitted + p.foulsSuffered
      : kind === 'fouls-committed' ? p.foulsCommitted
      : kind === 'fouls-suffered' ? p.foulsSuffered
      : kind === 'assist' ? p.assists
      : kind === 'goal-or-assist' ? p.goals + p.assists
      : kind === 'goal-or-card' ? p.goals + p.yellow + p.red
      : kind === 'player-sot' ? p.shotsOnTarget
      : p.shots
    if (below !== undefined) return value < below ? 'won' : 'lost'
    return value >= (atLeast ?? 1) ? 'won' : 'lost'
  }

  // ---- team markets ----
  const sotWanted = /on target/.test(m)
  const pick = (/** @type {'home'|'away'} */ side) => (kind === 'offsides' ? ts[side].offsides : sotWanted ? ts[side].shotsOnTarget : ts[side].shots)
  if (kind === 'team-n-shots') {
    const n = Number(m.match(/(\d+) or more/)?.[1])
    const side = teamSide(selection) ?? teamSide(market)
    if (!side || !Number.isFinite(n)) return 'undetermined'
    return pick(side) >= n ? 'won' : 'lost'
  }
  if (kind === 'most-shots') {
    const a = pick('home')
    const b = pick('away')
    const actual = a > b ? 'home' : b > a ? 'away' : 'tie'
    const choice = /^(draw|tie)\b/i.test(selection) ? 'tie' : teamSide(selection)
    return choice ? (choice === actual ? 'won' : 'lost') : 'undetermined'
  }
  // team-shots / offsides: Over/Under on one team's count, or on the match total
  const line = overUnder(selection) ?? overUnder(market)
  if (!line) return 'undetermined'
  if (/each team|both teams/.test(m) || /^(both|each)\b/i.test(selection)) return 'undetermined'
  const side = teamSide(market) ?? teamSide(selection)
  const wantsTeam = /\bteam\b/.test(m) && !/match/.test(m)
  if (wantsTeam && !side) return 'undetermined'
  return judgeTotal(side ? pick(side) : pick('home') + pick('away'), line)
}

function evaluateStatMarket(/** @type {any} */ leg, /** @type {any} */ game, /** @type {number} */ homeScore, /** @type {number} */ awayScore) {
  const market = String(leg.market ?? '')
  const selection = String(leg.selection ?? '')
  const text = `${market} ${selection}`
  const low = text.toLowerCase()
  const m = market.toLowerCase()

  // ---- fights -------------------------------------------------------------------------------------------------
  if (game.individual) {
    const f = game.fight
    if (/method of victory|win method|how (will|does) .* win|method/.test(m)) {
      if (!f?.winner) return 'undetermined'
      const parts = selection.match(/^(.*?)\s+(?:by|via|-)\s+(.+)$/i)
      if (!parts) return 'undetermined'
      if (!sameFighter(parts[1], f.winner)) return 'lost'
      const wantsDecision = /decision|points|\bdec\b/i.test(parts[2])
      if (f.decision) return wantsDecision ? 'won' : 'lost'
      if (wantsDecision) return 'lost'
      return 'undetermined' // a finish: the feed doesn't say KO/TKO vs submission
    }
    if (/distance/.test(low)) {
      if (!f?.winner) return 'undetermined'
      if (/^yes\b/i.test(selection)) return f.decision ? 'won' : 'lost'
      if (/^no\b/i.test(selection)) return f.decision ? 'lost' : 'won'
      return 'undetermined'
    }
    if (/rounds?/.test(m) && overUnder(selection)) {
      if (!f?.winner || !Number.isFinite(f.elapsedRounds)) return 'undetermined'
      return judgeTotal(f.elapsedRounds, /** @type {any} */ (overUnder(selection)))
    }
    return null
  }

  const stats = game.stats
  if (!stats) return null
  const sides = /** @type {const} */ (['home', 'away'])
  const teamIn = (/** @type {string} */ t) => {
    const hits = sides.filter((side) => mentions(t, game[side === 'home' ? 'homeTeam' : 'awayTeam']))
    return hits.length === 1 ? hits[0] : null
  }

  // Two stat markets in one bet ("Over 4.5 corners & over 1.5 cards", "Each Team Corners & Cards Shown") are not the first
  // one alone: reading just that part would settle the whole bet on half of it.
  if ((/&|\band\b/.test(m) || /&/.test(selection)) && /corner|card|shot|foul|assist|save/.test(m + ' ' + selection.toLowerCase())) return 'undetermined'

  // ---- shots, fouls, assists, goalkeeper saves (need the match detail) -------------------------------------------
  const detail = evaluateDetailMarket(leg, game, stats)
  if (detail) return detail

  // ---- corners ------------------------------------------------------------------------------------------------
  if (/\bcorners?\b/.test(low)) {
    if (/race|first|last|handicap|multi|1st|2nd|half|exact|\bto\b.*\bcorner/.test(low) && !/most corners/.test(low)) return 'undetermined'
    if (!stats.corners) return 'undetermined'
    const { home, away } = stats.corners
    if (/most corners|corner (match )?bet|corners? 1x2/.test(low)) {
      const actual = home > away ? 'home' : away > home ? 'away' : 'tie'
      const pick = /^(draw|tie)\b/i.test(selection.trim()) ? 'tie' : teamIn(selection)
      return pick ? (pick === actual ? 'won' : 'lost') : 'undetermined'
    }
    const pick = overUnder(selection) ?? overUnder(market)
    if (!pick) return 'undetermined'
    const side = teamIn(market) ?? teamIn(selection)
    return judgeTotal(side ? stats.corners[side] : home + away, pick)
  }

  // ---- cards --------------------------------------------------------------------------------------------------
  if (/\b(cards?|bookings?|booked|carded|sent off)\b/.test(low) && !/\bcorners?\b/.test(low)) {
    if (/player|to be|first|handicap|half|1st|2nd|sent off|red/.test(m + ' ' + selection.toLowerCase().replace(/^(over|under).*/, ''))) {
      // "Player to be booked" / "to be sent off" - settled below; anything else card-shaped isn't understood.
      if (!/to be (booked|carded|sent off|shown)|player to be/.test(low)) return 'undetermined'
    }
    if (/to be (booked|carded|shown a (yellow|card))|player to be (booked|carded)/.test(low)) {
      if (!statsComplete(game, homeScore, awayScore) && !stats.cards.length) return 'undetermined'
      const who = selection.replace(/\s+to be (booked|carded).*$/i, '').trim() || market
      const hit = stats.cards.some((/** @type {any} */ c) => c.player && samePlayer(who, c.player))
      return hit ? 'won' : statsComplete(game, homeScore, awayScore) ? 'lost' : 'undetermined'
    }
    if (/to be sent off/.test(low)) {
      const who = selection.replace(/\s+to be sent off.*$/i, '').trim()
      const hit = stats.cards.some((/** @type {any} */ c) => c.red && c.player && samePlayer(who, c.player))
      return hit ? 'won' : statsComplete(game, homeScore, awayScore) ? 'lost' : 'undetermined'
    }
    const pick = overUnder(selection) ?? overUnder(market)
    if (!pick) return 'undetermined'
    if (!statsComplete(game, homeScore, awayScore) && !stats.cards.length) return 'undetermined'
    const side = teamIn(market) ?? teamIn(selection)
    const mine = (/** @type {any} */ c) => !side || c.side === side
    // Bookmakers differ on what a red counts for (1, or 2 on some books' "total cards"): when that changes
    // the answer, say so rather than guess.
    const points = /points/.test(low)
    const yellows = stats.cards.filter((/** @type {any} */ c) => mine(c) && !c.red).length
    const reds = stats.cards.filter((/** @type {any} */ c) => mine(c) && c.red).length
    if (points) return judgeTotal(yellows * 10 + reds * 25, pick)
    const a = judgeTotal(yellows + reds, pick)
    const b = judgeTotal(yellows + reds * 2, pick)
    return a === b ? a : 'undetermined'
  }

  // ---- goalscorers --------------------------------------------------------------------------------------------
  if (/goal ?scorer|scorer|to score|hat[- ]?trick|brace|anytime/.test(low) && !/both teams|btts|to score (first|last)? ?(a )?penalty|\bhalf\b|1st|2nd/.test(low)) {
    const real = stats.goals.filter((/** @type {any} */ g) => !g.ownGoal)
    const complete = statsComplete(game, homeScore, awayScore)
    const who = selection.replace(/\s+to score.*$/i, '').replace(/\s+(anytime|first|last).*$/i, '').trim()
    const none = /^no (goal ?scorer|scorer)|^no goals?$|^none\b/i.test(selection.trim())
    const kindFirst = /first/.test(low)
    const kindLast = /last/.test(low)
    // "Team to score first" / "Arsenal to score anytime": the pick is a side, not a player. An own goal counts for
    // the side it was credited to.
    const pickedSide = who && !none ? teamIn(who) : null
    if (pickedSide || /\bteam\b/.test(m)) {
      if (!pickedSide || !complete) return 'undetermined'
      const goals = stats.goals.filter((/** @type {any} */ g) => g.side)
      if (kindFirst || kindLast) {
        if (!goals.length) return 'lost'
        return (kindFirst ? goals[0] : goals[goals.length - 1]).side === pickedSide ? 'won' : 'lost'
      }
      return goals.some((/** @type {any} */ g) => g.side === pickedSide) ? 'won' : 'lost'
    }
    const need = /hat[- ]?trick/.test(low) ? 3 : /brace|2 or more|two or more|2\+/.test(low) ? 2 : 1
    if (kindFirst || kindLast) {
      if (!complete) return 'undetermined'
      if (!real.length) return none ? 'won' : 'lost'
      const g = kindFirst ? real[0] : real[real.length - 1]
      return !none && g.player && samePlayer(who, g.player) ? 'won' : 'lost'
    }
    if (!who || none) return 'undetermined'
    const count = real.filter((/** @type {any} */ g) => g.player && samePlayer(who, g.player)).length
    if (count >= need) return 'won'
    return complete ? 'lost' : 'undetermined'
  }

  // ---- halves -------------------------------------------------------------------------------------------------
  if (/half|1st|2nd|\bht\b|\bhtft\b/.test(m)) {
    if (!statsComplete(game, homeScore, awayScore)) return 'undetermined'
    const h = halfScores(game)
    const second = /2nd|second/.test(m)
    const sideNow = (/** @type {{home: number, away: number}} */ x) => (x.home > x.away ? 'home' : x.away > x.home ? 'away' : 'draw')
    const pickSide = (/** @type {string} */ t) => (/^draw$|^tie$/i.test(t.trim()) ? 'draw' : teamIn(t.replace(/\s+(to win|win)$/i, '')))
    if (/half[- ]?time\s*\/\s*full[- ]?time|\bhtft\b|ht\/ft/.test(m)) {
      const parts = selection.split('/').map((x) => x.trim())
      if (parts.length !== 2) return 'undetermined'
      const ht = pickSide(parts[0])
      const ft = pickSide(parts[1])
      if (!ht || !ft) return 'undetermined'
      return ht === sideNow(h[1]) && ft === sideNow({ home: homeScore, away: awayScore }) ? 'won' : 'lost'
    }
    const goalsLine = overUnder(selection) ?? overUnder(market)
    if (/goals?|over\/under/.test(m) && goalsLine) {
      const half = second ? h[2] : h[1]
      return judgeTotal(half.home + half.away, goalsLine)
    }
    if (/result|winner|half[- ]?time$|^half time|^1st half$|^first half$/.test(m)) {
      const pick = pickSide(selection)
      if (!pick) return 'undetermined'
      return pick === sideNow(second ? h[2] : h[1]) ? 'won' : 'lost'
    }
    return 'undetermined'
  }

  // ---- correct score ------------------------------------------------------------------------------------------
  if (/correct score/.test(m)) {
    const sc = selection.match(/(\d+)\s*[-:]\s*(\d+)/)
    if (!sc) return 'undetermined'
    const [a, b] = [Number(sc[1]), Number(sc[2])]
    const side = teamIn(selection.replace(/(\d+)\s*[-:]\s*(\d+)/, ''))
    const [h, w] = side === 'away' ? [b, a] : [a, b]
    return h === homeScore && w === awayScore ? 'won' : 'lost'
  }

  return null
}

// 'won' | 'lost' | 'placed' | 'void' | 'undetermined' (game/race not
// finished or found yet, or the market isn't one of the settleable shapes
// below).
export function evaluateLeg(leg, games, raceResults) {
  if (leg.sport === 'racing') return evaluateRacingLeg(leg, raceResults)
  const game = findGame(leg, games)
  if (!game) return 'undetermined'
  const homeScore = game.scores.find((s) => s.name === game.homeTeam)?.score
  const awayScore = game.scores.find((s) => s.name === game.awayTeam)?.score
  if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) return 'undetermined'

  // A knockout that went to extra time or penalties: the printed score isn't the 90-minute one markets are struck on.
  if (game.extraTime) return 'undetermined'
  const free = evaluateFreeText(leg, game, homeScore, awayScore)
  if (free) return free

  if (leg.market === '1X2' || leg.market === 'Moneyline') {
    const winner = homeScore > awayScore ? game.homeTeam : awayScore > homeScore ? game.awayTeam : 'Draw'
    if (winner === 'Draw') return leg.selection === 'Draw' ? 'won' : 'lost'
    return (game.individual ? sameFighter : teamsMatch)(leg.selection, winner) ? 'won' : 'lost'
  }

  // Football's totals label always names the 2.5 line explicitly; the
  // generic-sports totals label carries its line inside the outcome name
  // itself (e.g. "Over 224.5"), which is also what ends up as
  // leg.selection - either way the line to check against is the number in
  // whichever string actually has it.
  const lineMatch = (leg.market.match(/Over\/Under ([\d.]+)/) ?? leg.selection.match(/([\d.]+)/)) ?? null
  if (lineMatch && /^(Over|Under)\b/.test(leg.selection)) {
    const line = Number(lineMatch[1])
    const total = homeScore + awayScore
    const isOver = total > line
    if (total === line) return 'void'
    return (leg.selection.startsWith('Over') && isOver) || (leg.selection.startsWith('Under') && !isOver) ? 'won' : 'lost'
  }

  if (leg.market === 'Both Teams to Score') {
    const btts = homeScore > 0 && awayScore > 0
    return (leg.selection === 'Yes' && btts) || (leg.selection === 'No' && !btts) ? 'won' : 'lost'
  }

  if (leg.market === 'Draw No Bet') {
    if (homeScore === awayScore) return 'void'
    const winner = homeScore > awayScore ? game.homeTeam : game.awayTeam
    return teamsMatch(leg.selection, winner) ? 'won' : 'lost'
  }

  // Point spread / handicap (NBA/NHL/MLB/NFL - see netlify/functions/sport.js).
  // The selection bakes in the team and its signed line, e.g. "Phillies -1.5"
  // or "Lakers +3.5". The pick covers if that team's score plus its line beats
  // the opponent's; an exact tie on the adjusted score is a push (stake back).
  // Without this, spread bets on those sports never matched a settleable market
  // and sat pending forever even though the final score was available.
  if (leg.market === 'Spread') {
    const m = String(leg.selection).match(/^(.*?)\s*([+-]?\d+(?:\.\d+)?)\s*$/)
    if (!m) return 'undetermined'
    const backedTeam = m[1].trim()
    const line = Number(m[2])
    const backedHome = teamsMatch(backedTeam, game.homeTeam)
    const backedAway = teamsMatch(backedTeam, game.awayTeam)
    // Ambiguous or unmatched team name - fall back to manual rather than guess.
    if (backedHome === backedAway) return 'undetermined'
    const teamScore = backedHome ? homeScore : awayScore
    const oppScore = backedHome ? awayScore : homeScore
    const adjusted = teamScore + line
    if (adjusted === oppScore) return 'void'
    return adjusted > oppScore ? 'won' : 'lost'
  }

  return 'undetermined'
}

// Standard accumulator rule: any confirmed loser sinks the whole bet
// immediately (no need to wait on other legs); otherwise every leg needs
// to be resolved, void legs don't block a win, and it's a win only once
// nothing is left outstanding. 'placed' only ever shows up here for a
// single-leg each-way bet (the only shape BetBuilderSheet allows each-way
// on), so it never has to compete with other legs' outcomes.
export function evaluateEntry(entry, games, raceResults) {
  return evaluateEntryDetailed(entry, games, raceResults).status
}

// Same rules as evaluateEntry, but keeps the per-leg outcomes so callers can
// re-price a winning multi that contains a void leg (see voidAdjustedReturn).
export function evaluateEntryDetailed(entry, games, raceResults) {
  const outcomes = entry.selections.map((leg) => evaluateLeg(leg, games, raceResults))
  if (outcomes.some((o) => o === 'lost')) return { status: 'lost', outcomes }
  if (outcomes.some((o) => o === 'undetermined')) return { status: null, outcomes }
  if (outcomes.some((o) => o === 'placed')) return { status: 'placed', outcomes }
  return { status: outcomes.every((o) => o === 'void') ? 'void' : 'won', outcomes }
}

// A void leg in an otherwise-winning multi doesn't sink the bet, but it must
// not be paid on either - the standard bookmaker rule is to set that leg to
// odds 1.00 and re-price the accumulator, so the punter gets the rest of the
// multi at its real price.
//
// Recomputes stake x odds unconditionally now, not only when a void leg
// needs adjusting - "the stored potentialReturn was computed honestly at
// bet time" was true of the legitimate client (BetBuilderSheet), but both
// bet_posts/manual_entries' UPDATE policies let the row's own author set
// potential_return to anything via a raw API call up until settlement,
// with no server-side check that it matches stake x odds. For a plain win
// with no void legs, this used to trust whatever number was already on
// the row (see the "leave potential_return alone" comment this replaced)
// - a whole-app security audit confirmed live that an inflated
// potential_return set that way survived settlement untouched, since
// this function was the one place that could have corrected it and
// didn't. It still leaves a genuinely-unresolvable case alone (see the
// two remaining early returns below) rather than writing a wrong number.
export function voidAdjustedReturn(entry, outcomes) {
  if (outcomes.every((o) => o === 'void')) return undefined
  if (!Number.isFinite(Number(entry.stake))) return undefined
  const odds = entry.selections.reduce((acc, leg, i) => (outcomes[i] === 'void' ? acc : acc * Number(leg.odds)), 1)
  if (!Number.isFinite(odds)) return undefined
  return Math.round(Number(entry.stake) * odds * 100) / 100
}

// Turns an evaluateEntryDetailed() result into what to actually write on
// settlement: the DB status plus any potentialReturn correction (void-leg
// re-pricing or an each-way place). Pure, and deliberately table-agnostic -
// bet_posts and manual_entries share the same status/potential_return
// columns (see supabase/schema.sql), so this is the one place that decides
// the payout for both, rather than settlement.js and auto-settle.js each
// hand-rolling their own copy of this branching and risking the two
// disagreeing. Returns null when there's nothing to settle yet
// (evaluateEntryDetailed found an undetermined leg).
export function resolveSettlement(entry, { status, outcomes }) {
  if (!status) return null
  // A single each-way leg is priced through the each-way structure for BOTH a
  // place AND a win: half the stake on the win part (full odds), half on the
  // place part (odds shortened by the fraction). 'placed' only ever arises for
  // this shape - but a *winning* each-way single must use the each-way WIN
  // return too, not the generic stake x full odds below. That generic figure
  // (voidAdjustedReturn) treats the whole stake as riding at full odds, which
  // double-counts the place half and overpays the winner: £10 e/w at 5.0 on
  // 1/4 terms pays £35 (£5x5.0 + £5x2.0), not £50. Because settlement now
  // always overrides potential_return on a win (the tamper-proofing fix), a
  // winning e/w single would otherwise have its correct bet-time figure
  // actively replaced with the inflated one. Straight (non-e/w) bets keep the
  // stake x odds path.
  if (status === 'placed' || (status === 'won' && entry.selections.length === 1 && entry.selections[0]?.eachWay)) {
    const leg = entry.selections[0]
    const terms = { fraction: leg.eachWayFraction, places: leg.eachWayPlaces }
    const part = status === 'placed' ? 'place' : 'win'
    return { status: 'won', potentialReturnOverride: Math.round(computeEachWayReturn(entry.stake, leg.odds, terms, part) * 100) / 100 }
  }
  return { status, potentialReturnOverride: status === 'won' ? voidAdjustedReturn(entry, outcomes) : undefined }
}
