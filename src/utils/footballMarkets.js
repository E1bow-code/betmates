// The football markets a bookmaker lists beyond what our odds feed prices (corners, cards, shots, fouls,
// handicaps, correct score, goalkeeper saves ...), so a slip can carry any of them. Slipmates never places a bet,
// so for these the person types the line and the price they were offered - exactly like "Log a bet you've placed".
//
// `name` is the market text saved on the leg. It is chosen to match what src/lib/betEvaluation.js already
// understands (corners / cards / scorers / halves / correct score), so those settle by themselves from ESPN's stats;
// the rest come back 'undetermined' there and are settled by hand, which is the safe default. Careful when renaming:
// betEvaluation matches on words, so a name containing "to score", "anytime" or "correct score" is read as that
// market even when it isn't (footballMarkets.test.js pins every name to the result it should get).
//
// `kind` says which little form the picker shows (see buildFootballLeg):
//   result3   Home / Draw / Away                 result2    Home / Away
//   yesno     Yes / No                           total      Over|Under + line
//   teamTotal Team + Over|Under + line           team       just pick a team (the market says the rest)
//   handicap  Team + +/- line                    player     a player's name
//   playerLine Player + "N or more"              score      a scoreline, home-away
//   text      free text (combos & oddities)      margin     Team + winning margin (or a draw)
//
// `feed` (optional) matches labels our odds feed already prices, so the same market isn't offered twice.
// `autoSettles: false` marks the ones the results feed can't answer (anything by half, "first to N corners", who qualifies, a
// free-text combination of stat markets). A bet on one doesn't carry the listed-match id, so its poster can mark it by hand -
// it's stamped as hand-marked and doesn't count on the leaderboards. Everything else settles itself, and
// footballMarkets.test.js proves that list is exactly right against a real match.
// `validate` (free-text markets that DO settle) refuses a selection the settler wouldn't be able to read.

/** @typedef {'result3'|'result2'|'yesno'|'total'|'teamTotal'|'team'|'handicap'|'player'|'playerLine'|'score'|'text'|'margin'} MarketKind */
/** @typedef {{ id: string, label: string, name: string, kind: MarketKind, line?: number, hint?: string, feed?: RegExp, autoSettles?: false, validate?: (text: string) => string | null }} CatalogMarket */

/** @type {{ group: string, markets: CatalogMarket[] }[]} */
export const FOOTBALL_MARKET_GROUPS = [
  {
    group: 'Match result',
    markets: [
      { id: 'match-odds', label: 'Match Odds', name: 'Match Odds', kind: 'result3', feed: /^1X2|match (odds|result)/i },
      { id: 'to-qualify', autoSettles: false, label: 'To Qualify', name: 'To Qualify', kind: 'result2' },
      { id: 'draw-no-bet', label: 'Draw No Bet', name: 'Draw No Bet', kind: 'result2', feed: /^draw no bet/i },
      { id: 'winning-margin', label: 'Winning Margin', name: 'Winning Margin', kind: 'margin' },
      { id: 'handicap', label: 'Handicap Betting', name: 'Handicap', kind: 'handicap' },
      { id: 'win-to-nil', label: 'To Win to Nil', name: 'To Win to Nil', kind: 'team' },
      { id: 'result-and-goals', label: 'Match Odds & Over/Under Goals', name: 'Match Odds & Over/Under Goals', kind: 'text', hint: 'e.g. Arsenal & Over 2.5', validate: (t) => (/^\s*[^&]+\s*&\s*(over|under)\s*\d+(\.\d+)?\s*$/i.test(t) || /^\s*(over|under)\s*\d+(\.\d+)?\s*&\s*[^&]+$/i.test(t) ? null : 'Write it as the result and the line, e.g. Arsenal & Over 2.5.') }
    ]
  },
  {
    group: 'Goals',
    markets: [
      { id: 'goals-ou', label: 'Over/Under Goals', name: 'Total Goals', kind: 'total', line: 2.5, feed: /over\/under .* goals|alternate total goals/i },
      { id: 'btts', label: 'Both Teams to Score', name: 'Both Teams to Score', kind: 'yesno', feed: /^both teams to score/i },
      { id: 'correct-score', label: 'Correct Score', name: 'Correct Score', kind: 'score' },
      { id: 'correct-score-combo', label: 'Correct Score Combinations', name: 'Score Combinations', kind: 'text', hint: 'e.g. 1-0, 2-0 or 2-1', validate: (t) => ((t.match(/\d+\s*[-:]\s*\d+/g) ?? []).length >= 2 ? null : 'List at least two scores, e.g. 1-0, 2-0 or 2-1.') }
    ]
  },
  {
    group: 'Goalscorer',
    markets: [
      { id: 'player-score', label: 'Player to Score', name: 'Player to Score', kind: 'player', feed: /^anytime goalscorer/i },
      { id: 'player-score-multi', label: 'Player to Score Multiple Goals', name: 'Player to Score 2 or More Goals', kind: 'player' },
      { id: 'score-or-assist', label: 'To Score Or Assist', name: 'Player Goal or Assist', kind: 'player' },
      { id: 'anytime-assist', label: 'Anytime Assist', name: 'Player to Assist', kind: 'player' }
    ]
  },
  {
    group: 'Corners',
    markets: [
      { id: 'corners-total', label: 'Total Match Corners', name: 'Total Match Corners', kind: 'total', line: 9.5 },
      { id: 'corners-ou', label: 'Over/Under Corners', name: 'Over/Under Corners', kind: 'total', line: 9.5 },
      { id: 'corners-team', label: 'Each Team Total Corners', name: 'Team Total Corners', kind: 'teamTotal', line: 4.5 },
      { id: 'corners-1h', autoSettles: false, label: '1st Half Corners', name: '1st Half Corners', kind: 'total', line: 4.5 },
      { id: 'corners-match-bet', label: 'Corner Match Bet', name: 'Corner Match Bet', kind: 'result3' },
      { id: 'corners-handicap', label: 'Corners Handicap', name: 'Corners Handicap', kind: 'handicap' },
      { id: 'corners-each-half', autoSettles: false, label: 'Corners in Each Half', name: 'Corners in Each Half', kind: 'text', hint: 'e.g. Over 4.5 in each half' },
      { id: 'corners-race', autoSettles: false, label: 'Corner Race Markets', name: 'Corner Race', kind: 'text', hint: 'e.g. Arsenal first to 5 corners' },
      { id: 'corners-alt-1h', autoSettles: false, label: 'Alternate First Half Corners', name: 'Alternate First Half Corners', kind: 'text', hint: 'e.g. Over 5.5' },
      { id: 'goals-corners-half', autoSettles: false, label: 'Each Half Goals & Corners', name: 'Each Half Goals & Corners', kind: 'text' }
    ]
  },
  {
    group: 'Shots',
    markets: [
      { id: 'shots-match', label: 'Match Shots', name: 'Match Shots', kind: 'total', line: 24.5 },
      { id: 'shots-team', label: 'Team Shots', name: 'Team Shots', kind: 'teamTotal', line: 12.5 },
      { id: 'sot-team', label: 'Team Shots On Target', name: 'Team Shots On Target', kind: 'teamTotal', line: 4.5 },
      { id: 'sot-each-team', autoSettles: false, label: 'Each Team Shots On Target', name: 'Each Team Shots On Target', kind: 'text', hint: 'e.g. Both teams over 3.5' },
      { id: 'sot-each-half', autoSettles: false, label: 'Team Shots On Target In Each Half', name: 'Team Shots On Target In Each Half', kind: 'text', hint: 'e.g. Arsenal 2+ in each half' },
      { id: 'team-5-shots', label: 'Team To Have 5 Or More Shots', name: 'Team To Have 5 Or More Shots', kind: 'team' },
      { id: 'team-6-shots', label: 'Team To Have 6 Or More Shots', name: 'Team To Have 6 Or More Shots', kind: 'team' },
      { id: 'team-7-shots', label: 'Team To Have 7 Or More Shots', name: 'Team To Have 7 Or More Shots', kind: 'team' },
      { id: 'team-8-shots', label: 'Team To Have 8 Or More Shots', name: 'Team To Have 8 Or More Shots', kind: 'team' },
      { id: 'team-9-shots', label: 'Team To Have 9 Or More Shots', name: 'Team To Have 9 Or More Shots', kind: 'team' },
      { id: 'most-sot', label: 'Team Most Shots on Target', name: 'Team Most Shots on Target', kind: 'result3' },
      { id: 'most-sot-half', autoSettles: false, label: 'Team Most Shots on Target in Each Half', name: 'Team Most Shots on Target in Each Half', kind: 'team' },
      { id: 'player-sot', label: 'Player Shots On Target', name: 'Player Shots On Target', kind: 'playerLine' },
      { id: 'player-shots', label: 'Player Shots', name: 'Player Shots', kind: 'playerLine' },
      { id: 'player-sot-each-half', autoSettles: false, label: 'Player To Have 1 or More Shots on Target in Each Half', name: 'Player To Have 1 or More Shots on Target in Each Half', kind: 'player' }
    ]
  },
  {
    group: 'Fouls & cards',
    markets: [
      { id: 'cards-total', label: 'Over/Under Cards', name: 'Total Cards', kind: 'total', line: 3.5 },
      { id: 'cards-team', label: 'Each Team Cards Shown', name: 'Team Total Cards', kind: 'teamTotal', line: 1.5 },
      { id: 'player-carded', label: 'Player Shown a Card', name: 'Player to be Shown a Card', kind: 'player' },
      { id: 'red-card', label: 'Red Card Markets', name: 'Player to be Sent Off', kind: 'player', hint: 'Player to be sent off' },
      { id: 'score-or-card', label: 'To Score Or To Be Shown A Card', name: 'Player Goal or Card', kind: 'player' },
      { id: 'player-foul', label: 'Player To Commit A Foul', name: 'Player To Commit A Foul', kind: 'player' },
      { id: 'player-fouled', label: 'Player To Be Fouled', name: 'Player To Be Fouled', kind: 'player' },
      { id: 'player-foul-inv', label: 'Player Foul Involvements', name: 'Player Foul Involvements', kind: 'playerLine' },
      { id: 'cards-each-half', autoSettles: false, label: 'Cards in Each Half', name: 'Cards in Each Half', kind: 'text', hint: 'e.g. Over 1.5 in each half' },
      { id: 'most-cards-half', autoSettles: false, label: 'Most Cards in Each Half', name: 'Most Cards in Each Half', kind: 'text', hint: 'e.g. Arsenal in the 1st half' },
      { id: 'corners-cards-team', autoSettles: false, label: 'Each Team Corners & Cards Shown', name: 'Each Team Corners & Cards Shown', kind: 'text' }
    ]
  },
  {
    group: 'Other',
    markets: [
      { id: 'gk-saves', label: 'Goalkeeper Saves', name: 'Goalkeeper Saves', kind: 'playerLine' },
      { id: 'gk-saves-1h', autoSettles: false, label: 'Goalkeeper Saves in First Half', name: 'Goalkeeper Saves in First Half', kind: 'playerLine' }
    ]
  }
]

/** Flat id -> market lookup. */
export const FOOTBALL_MARKETS_BY_ID = Object.fromEntries(FOOTBALL_MARKET_GROUPS.flatMap((g) => g.markets.map((m) => [m.id, m])))

/**
 * The catalogue groups still worth offering for a fixture: markets our feed already prices for it (matched by the
 * labels in `feedLabels`) are dropped, and a group left empty disappears.
 * @param {string[]} [feedLabels]
 */
export function extraFootballMarketGroups(feedLabels = []) {
  return FOOTBALL_MARKET_GROUPS.map(({ group, markets }) => ({
    group,
    markets: markets.filter((m) => !(m.feed && feedLabels.some((l) => m.feed?.test(String(l)))))
  })).filter((g) => g.markets.length)
}

/** Which form fields a kind needs - drives both the picker UI and the validation below. */
export const KIND_FIELDS = {
  result3: ['pick'],
  result2: ['pick'],
  yesno: ['pick'],
  total: ['side', 'line'],
  teamTotal: ['team', 'side', 'line'],
  team: ['team'],
  handicap: ['team', 'line'],
  player: ['player'],
  playerLine: ['player', 'atLeast'],
  score: ['home', 'away'],
  text: ['text'],
  margin: ['team', 'margin']
}

export const MARGIN_OPTIONS = ['1 goal', '2 goals', '3 goals', '4+ goals']
export const AT_LEAST_OPTIONS = [1, 2, 3, 4, 5, 6]

const clean = (v) => String(v ?? '').trim().replace(/\s+/g, ' ')

// "2.5" / "2,5" -> 2.5. Handicap lines may carry a sign; a total's line must be positive.
function parseLine(raw, { signed = false } = {}) {
  const n = Number(String(raw ?? '').trim().replace(',', '.'))
  if (!Number.isFinite(n)) return null
  if (!signed && n <= 0) return null
  return n
}

const signed = (n) => (n > 0 ? `+${n}` : String(n))

/**
 * Turn the picker's form values into the `selection` text for a catalogue market, or an `error` string to show.
 * `teams` is `{ home, away }` (the fixture's names); `fields` holds whatever the kind's form collected.
 * @param {CatalogMarket} market
 * @param {{ home: string, away: string }} teams
 * @param {Record<string, any>} fields
 * @returns {{ selection: string } | { error: string }}
 */
export function buildSelection(market, teams, fields = {}) {
  const f = fields
  switch (market.kind) {
    case 'result3':
    case 'result2': {
      const pick = clean(f.pick)
      if (!pick) return { error: 'Choose a result.' }
      return { selection: pick }
    }
    case 'yesno':
      return f.pick === 'Yes' || f.pick === 'No' ? { selection: f.pick } : { error: 'Choose Yes or No.' }
    case 'total': {
      const line = parseLine(f.line)
      if (!(f.side === 'Over' || f.side === 'Under')) return { error: 'Choose Over or Under.' }
      if (line === null) return { error: 'Enter the line, e.g. 9.5.' }
      return { selection: `${f.side} ${line}` }
    }
    case 'teamTotal': {
      const team = clean(f.team)
      const line = parseLine(f.line)
      if (!team) return { error: 'Choose a team.' }
      if (!(f.side === 'Over' || f.side === 'Under')) return { error: 'Choose Over or Under.' }
      if (line === null) return { error: 'Enter the line, e.g. 4.5.' }
      return { selection: `${team} ${f.side} ${line}` }
    }
    case 'team':
      return clean(f.team) ? { selection: clean(f.team) } : { error: 'Choose a team.' }
    case 'handicap': {
      const team = clean(f.team)
      const line = parseLine(f.line, { signed: true })
      if (!team) return { error: 'Choose a team.' }
      if (line === null) return { error: 'Enter the handicap, e.g. -1.5 or +1.' }
      return { selection: `${team} ${signed(line)}` }
    }
    case 'player':
      return clean(f.player).length >= 2 ? { selection: clean(f.player) } : { error: "Type the player's name." }
    case 'playerLine': {
      const player = clean(f.player)
      const n = Number(f.atLeast)
      if (player.length < 2) return { error: "Type the player's name." }
      if (!Number.isInteger(n) || n < 1) return { error: 'Choose how many.' }
      return { selection: `${player} ${n}+` }
    }
    case 'score': {
      const h = Number(f.home)
      const a = Number(f.away)
      if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0 || String(f.home ?? '') === '' || String(f.away ?? '') === '') {
        return { error: 'Enter both scores.' }
      }
      // Home-away, the order betEvaluation reads a correct score in.
      return { selection: `${h}-${a}` }
    }
    case 'margin': {
      const team = clean(f.team)
      if (!team) return { error: 'Choose a team, or Draw.' }
      if (/^draw$/i.test(team)) return { selection: 'Draw' }
      if (!MARGIN_OPTIONS.includes(f.margin)) return { error: 'Choose the winning margin.' }
      return { selection: `${team} by ${f.margin}` }
    }
    default: {
      const text = clean(f.text)
      if (text.length < 2) return { error: 'Describe your selection.' }
      const problem = market.validate ? market.validate(text) : null
      return problem ? { error: problem } : { selection: text }
    }
  }
}

/**
 * The finished slip leg for a catalogue market - the same shape GamePicker's priced picks make, minus the
 * bookmaker/link/market key (there is no feed price to link to or track closing-line value against).
 * Returns `{ error }` when the form is incomplete or the odds can't be read.
 * @param {{ market: CatalogMarket, fixture: { homeTeam: string, awayTeam: string, kickoff?: string, id?: string }, fields: Record<string, any>, odds: number | null }} args
 */
export function buildFootballLeg({ market, fixture, fields, odds }) {
  const sel = buildSelection(market, { home: fixture.homeTeam, away: fixture.awayTeam }, fields)
  if ('error' in sel) return sel
  if (!(Number.isFinite(odds) && odds > 1)) return { error: 'Enter your odds, e.g. 2.5 or 6/4.' }
  return {
    leg: {
      event: `${fixture.homeTeam} v ${fixture.awayTeam}`,
      market: market.name,
      selection: sel.selection,
      odds,
      bookmaker: '',
      sport: 'football',
      kickoff: fixture.kickoff,
      // The listed-match id is what hands a bet's result to the system. A market the results feed can't answer goes without it,
      // so the poster can mark it - and it shows as hand-marked and stays off the boards.
      ...(market.autoSettles === false ? {} : { eventId: fixture.id }),
      manualOdds: true
    }
  }
}
