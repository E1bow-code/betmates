// Best-effort extraction from a photographed bet slip's raw OCR text. Real
// slips vary wildly by bookmaker and layout, so this only ever guesses the
// two fields that are reliably printed in a recognisable shape - a price
// and a stake - and leaves event/market/selection for the user to read off
// rawText and type in themselves (see ManualEntrySheet.jsx). Never throws:
// worst case every guess is null and the form just starts blank, same as
// opening it directly.

// Paddy Power prints bet-builder prices with a DECIMAL numerator ("1.28/1" = 2.28). The lookbehind
// stops "28/1" being read out of the middle of it (that gave odds of 29), or a slice of a bet id.
const FRACTION_RE = /(?<![\d./])(\d{1,3}(?:\.\d{1,2})?)\s*\/\s*(\d{1,3})\b/g
// Excludes a number immediately preceded by "£" so a stake like "£10.00"
// isn't also guessed as the odds.
const DECIMAL_ODDS_RE = /(?<!£)(?<!£\s)\b([1-9]\d{0,2}\.\d{1,2})\b/
// Same-line only ([^\d\n], not \D - that would reach across a line break and grab the
// amount belonging to the NEXT label). "bet" needs a £ so "Bet ID: 0/1681..." isn't a stake.
const STAKE_RE = /(?:stake[^\d\n£]{0,6}£?|bet\s+amount[^\d\n£]{0,6}£?|\bbet\b[^\d\n£]{0,6}£)\s*(\d+(?:\.\d{1,2})?)/i
const CURRENCY_RE = /£\s*(\d+(?:\.\d{1,2})?)/

// Words that mark a line as a betting MARKET ("Both Teams To Score", "Match Odds"...),
// which is how a selection line is told apart from page furniture ("Find", "My Bets").
const MARKET_WORDS =
  /both teams to score|btts|match (odds|result|betting)|to win|win or draw|double chance|draw no bet|over\/under|total goals|goals?\b|handicap|spread|moneyline|correct score|first goal|anytime|scorer|corners|cards|booking|clean sheet|to qualify|half time|first half|second half|method of victory|round betting/i
// "Starting in 56 minutes", "20:00 Today", "Sat 14:00" - kick-off lines, not selections.
const TIMING_LINE = /^starting in\b|^\d{1,2}:\d{2}\b|\b(today|tomorrow|tonight)$|^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i
// "Lincoln v Stoke". Not "Method of Victory - A v B" (a market-dash-event line) and not a priced line.
const EVENT_LINE = /^(?!.*\s[-–—]\s)(.{2,50}?)\s+v(?:s)?\.?\s+(.{2,50})$/i
const PRICE_END = /\s(\d{1,3}\s*\/\s*\d{1,3}|\d{1,3}\.\d{1,2})$/

// Multi-selection layout used by bookmakers' "My Bets" lists (Paddy Power and
// similar): an event line, a kick-off line, then selection / market line pairs,
// repeated per event:
//   Lincoln v Stoke
//   Starting in 56 minutes
//   Yes
//   Both Teams To Score
// Returns [{ event, selection, market }]. Only ever returns 2+ legs - one leg is
// better handled by the single-selection guess in parseSlipText.
const DASH_LEG = /^(.{2,}?)\s+[-–—]\s+(.{2,})$/
// A line that could be part of a leg, as opposed to the receipt furniture around it.
const NOT_A_LEG = /£|^(stake|potential|returns?|total|cash\s*out|boosted|power\s*up|promotion|bet\s*id|add\s+to|hide|close|reuse|fancy)\b|\d{1,3}\s*\/\s*\d{1,3}$/i
function isLegLine(line) {
  return !NOT_A_LEG.test(line) && !TIMING_LINE.test(line)
}

export function parseLegs(lines) {
  const legs = []
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(EVENT_LINE)
    if (!m || PRICE_END.test(lines[i]) || TIMING_LINE.test(lines[i])) continue
    const event = lines[i].trim()
    let j = i + 1
    while (j < lines.length && TIMING_LINE.test(lines[j])) j++
    // "Selection - Market" on one line (a bet receipt: "Under 3.5 Goals - Over/Under 3.5 Goals").
    while (j < lines.length && isLegLine(lines[j]) && DASH_LEG.test(lines[j])) {
      const [, selection, market] = lines[j].match(DASH_LEG)
      legs.push({ event, selection: selection.trim(), market: market.trim() })
      j++
    }
    // Selection on one line, market on the next. The selection may itself contain market words
    // ("Under 3.5 Goals" over "Over/Under 3.5 Goals"), so rather than demanding it doesn't, stop at
    // anything that is clearly furniture (stake/returns/cash out/prices/£).
    while (j + 1 < lines.length && isLegLine(lines[j]) && !EVENT_LINE.test(lines[j]) && isLegLine(lines[j + 1]) && MARKET_WORDS.test(lines[j + 1]) && lines[j] !== lines[j + 1]) {
      legs.push({ event, selection: lines[j], market: lines[j + 1] })
      j += 2
    }
  }
  return legs.length >= 2 ? legs : []
}

// Paddy Power's open accumulator card (long ones scroll, so people screenshot it in two or three
// overlapping pieces). One block per leg, the price on the SELECTION line, the market and event after it,
// and the event name can wrap onto a second line:
//   Yes                                         0.52/1
//   Both Teams To Score - AGF v FC Twente
//   Starting in 18 minutes
//   Hearts                                      1.92/1
//   Result & Both to Score - Hearts v Borac Banja
//   Luka
//   Starting in 18 minutes
// Returns [{ event, market, selection, price }] - deduped, because overlapping screenshots repeat legs.
const SELECTION_PRICE = /^(.{1,60}?)\s+(\d{1,3}(?:\.\d{1,2})?\s*\/\s*\d{1,3})$/
const MARKET_EVENT = /^(.{2,60}?)\s+[-–—]\s+(.+\s+v(?:s)?\.?\s+.*)$/i
export function parseAccaLegs(lines) {
  const legs = []
  const seen = new Set()
  for (let i = 0; i < lines.length - 1; i++) {
    const sel = lines[i].match(SELECTION_PRICE)
    if (!sel || TIMING_LINE.test(lines[i])) continue
    let me = lines[i + 1].match(MARKET_EVENT)
    let event
    let j = i + 2
    if (me) {
      event = me[2].trim()
      // A long event name wraps: keep joining lines until the kick-off line (or the next leg) shows up.
      while (j < lines.length && !TIMING_LINE.test(lines[j]) && !SELECTION_PRICE.test(lines[j]) && !/£|^stake\b/i.test(lines[j]) && j - i < 4) {
        event += ' ' + lines[j].trim()
        j++
      }
    } else {
      // William Hill: the market ("Bout Betting") on one line, the fixture ("A v B") on the next, then its date.
      const market = lines[i + 1]
      const fixture = lines[i + 2]
      if (!market || !fixture || SELECTION_PRICE.test(market) || TIMING_LINE.test(market) || /£|^stake\b/i.test(market)) continue
      if (!EVENT_LINE.test(fixture) || PRICE_END.test(fixture) || /£/.test(fixture)) continue
      me = [null, market]
      event = fixture.trim()
    }
    const [num, den] = sel[2].split('/').map((x) => Number(x.trim()))
    if (!(num > 0 && den > 0)) continue
    const leg = { event, market: me[1].trim(), selection: sel[1].trim(), price: Math.round((1 + num / den) * 100) / 100 }
    const key = `${leg.event}|${leg.market}|${leg.selection}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    legs.push(leg)
  }
  return legs.length >= 2 ? legs : []
}

// Bet365's open-bet card (My Bets, and the picture its Share button makes). The stake and bet type are one
// line - "£5.00 4 Fold" - then one block per leg: the selection with its price, the market, and the two
// teams stacked with the kick-off date/time down the right-hand side:
//   £5.00 4 Fold
//   ORL Magic 5/18   EARLY PAYOUT
//   Money Line
//   CHI Bulls Fri 11 Dec
//   ORL Magic 00:10
// The card shows no total price, so a fold's price is its legs' prices multiplied.
const FOLD_HEADER = /^£\s*(\d+(?:\.\d{1,2})?)\s+(?:(\d+)\s*-?\s*fold|(single|double|treble|accumulator))\b/i
const FOLD_COUNT = { single: 1, double: 2, treble: 3 }
const LEG_PRICE = /^(.{2,60}?)\s+(\d{1,3}\s*\/\s*\d{1,3}|\d{1,3}\.\d{1,2})\s*$/
const DATE_TAIL = /\s+(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+)?\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*$/i
const TIME_TAIL = /\s*\b\d{1,2}:\d{2}\s*$/
const FOLD_FOOTER = /^(to\s+return|returns?|cash\s*out|stake|bet\s*(ref|id)|£|total|reuse|share|early)/i
export function parseFoldLegs(lines) {
  const legs = []
  const cleaned = lines.map((l) => l.replace(/\bearly\s+payout\b/gi, '').replace(/\s+/g, ' ').trim()
    // OCR scatters icon/badge glyphs (©, ~, |) at line edges: drop them so "© ORL Magic 5/18 |" is a price line.
    .replace(/^[^\p{L}\p{N}£]+/u, '').replace(/[^\p{L}\p{N}/.)]+$/u, '')).filter(Boolean)
  for (let i = 0; i < cleaned.length - 1; i++) {
    const sel = cleaned[i].match(LEG_PRICE)
    if (!sel || FOLD_FOOTER.test(cleaned[i]) || TIMING_LINE.test(cleaned[i])) continue
    const market = cleaned[i + 1]
    if (LEG_PRICE.test(market) || FOLD_FOOTER.test(market)) continue
    const teams = []
    for (let j = i + 2; j < cleaned.length && teams.length < 2; j++) {
      if (LEG_PRICE.test(cleaned[j]) || FOLD_FOOTER.test(cleaned[j])) break
      const t = cleaned[j].replace(DATE_TAIL, '').replace(TIME_TAIL, '').trim()
      if (t) teams.push(t)
    }
    const event = teams.length === 2 ? `${teams[0]} v ${teams[1]}` : teams[0] ?? ''
    const [num, den] = sel[2].includes('/') ? sel[2].split('/').map((x) => Number(x.trim())) : [Number(sel[2]) - 1, 1]
    if (!(num > 0 && den > 0)) continue
    legs.push({ event, market, selection: sel[1].trim(), price: Math.round((1 + num / den) * 100) / 100 })
  }
  return legs
}

// A "Bet Builder (N legs)" card: the header says how many legs, then the event and kick-off, then N pairs of
// lines - the selection ("70+") over its market ("Tyson Fury Total Jabs Landed"). The market can be anything a
// bookmaker offers (jabs, corners, cards), so unlike parseLegs this does not need to recognise the wording: the
// layout and the leg count are what make it safe. Stops at the stake box.
const BUILDER_FURNITURE = /£|^(stake|potential|returns?|cash\s*out|boosted|power\s*up|promotion|bet\s*id|add\s+to|hide|close|reuse|fancy)\b/i
export function parseBuilderLegs(lines) {
  const headerIdx = lines.findIndex((l) => /^bet\s*builder\s*\((\d+)\s*legs?\)/i.test(l))
  if (headerIdx === -1) return []
  const count = Number(lines[headerIdx].match(/\((\d+)/)[1])
  let i = headerIdx + 1
  while (i < lines.length && !EVENT_LINE.test(lines[i])) {
    if (i - headerIdx > 4) return []
    i++
  }
  if (i >= lines.length || PRICE_END.test(lines[i])) return []
  const event = lines[i].trim()
  i++
  while (i < lines.length && TIMING_LINE.test(lines[i])) i++
  const legs = []
  // "Total Jabs" / "Total Corners" are real markets, so unlike isLegLine this doesn't treat a leading "Total" as furniture.
  const inBox = (l) => !BUILDER_FURNITURE.test(l) && !TIMING_LINE.test(l)
  while (i + 1 < lines.length && legs.length < count && inBox(lines[i]) && inBox(lines[i + 1])) {
    legs.push({ event, selection: lines[i].trim(), market: lines[i + 1].trim() })
    i += 2
  }
  return legs.length >= 2 ? legs : []
}

// Bet365's open "Bet Builder" card prints the price in the header ("BET BUILDER 21/10") but NOT how many legs there
// are, and puts the teams and kick-off AFTER the legs. So the count can't be used as parseBuilderLegs does; instead the
// legs are everything between that header and the teams block, read as selection-over-market pairs. It only answers
// when the shape is unmistakable - a kick-off line to find the teams by, and an even number of lines to pair - and
// returns [] otherwise, because a wrongly-read leg is worse than the "type it in" fallback.
// Smaller, compressed copies of the slip (a photo sent over WhatsApp) come back with the badge boxed in bars:
// "Shots on | SUB ON PLAY ON |". So the badge may be followed by stray bars, and a leg may end in a stray bar or colon.
const BUILDER_BADGE = /[\s|¦!]*\b(early\s*payout|sub\s*on\s*play\s*on|cash\s*out(?:\s*available)?|bet\s*boost|boosted)\b[\s|¦!.]*$/i
const STRAY_END = /[\s|¦:;!]+$/
const BUILDER_HEADER_PRICED = /^\W*bet\s*builder\s+\d{1,3}(?:\.\d{1,2})?\s*\/\s*\d{1,3}\s*$/i
const KICKOFF_INLINE = /\s+((?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+\d{1,2}\s+[a-z]{3,9}|\d{1,2}:\d{2})\s*$/i
const BUILDER_STOP = /£|^(stake|to\s*return|potential|returns?|cash\s*out|reuse|share)\b/i
export function parseBuilderLegsNoCount(lines) {
  const headerIdx = lines.findIndex((l) => BUILDER_HEADER_PRICED.test(l.trim()))
  if (headerIdx === -1) return []
  const body = []
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (BUILDER_STOP.test(lines[i])) break
    const clean = lines[i].replace(BUILDER_BADGE, '').replace(STRAY_END, '').trim()
    if (clean) body.push(clean)
  }
  // The first line carrying a kick-off (a date, or a time) marks the teams block.
  const k = body.findIndex((l) => KICKOFF_INLINE.test(l) || TIMING_LINE.test(l))
  // OCR reads each team's crest as stray marks ("| °° Bayer Leverkusen", "4 Eintracht Frankfurt"): drop them.
  const cleanTeam = (/** @type {string} */ t) => t.replace(/^(?:[^\p{L}\p{N}]+\s*)+/u, '').replace(/^[0-9Il]\s+(?=\p{Lu}\p{L}{2,})/u, '').trim()
  if (k === -1) return []
  const stripped = body[k].replace(KICKOFF_INLINE, '').trim()
  let home, away, legLines
  if (stripped && stripped !== body[k].trim()) {
    // "Bayer Leverkusen  Sat 19 Dec" / "Eintracht Frankfurt  14:30": each team shares a line with its kick-off part.
    home = cleanTeam(stripped)
    away = cleanTeam((body[k + 1] ?? '').replace(KICKOFF_INLINE, ''))
    legLines = body.slice(0, k)
  } else {
    // Teams on their own lines, kick-off lines after them.
    if (k < 2) return []
    home = cleanTeam(body[k - 2])
    away = cleanTeam(body[k - 1])
    legLines = body.slice(0, k - 2)
  }
  // A long selection wraps onto a second line ("Afonso Moreira: 1+ Shots on" / "Target"): a line ending on a
  // dangling word is joined to the next one, so each leg is still exactly selection + market.
  const DANGLING = /\b(on|of|to|the|and|in|at|for|or|v|vs)$/i
  for (let i = 0; i < legLines.length - 1; ) {
    if (DANGLING.test(legLines[i])) legLines.splice(i, 2, `${legLines[i]} ${legLines[i + 1]}`)
    else i++
  }
  if (!home || !away || TIMING_LINE.test(away) || legLines.length < 4 || legLines.length % 2) return []
  const event = `${home} v ${away}`
  const legs = []
  for (let i = 0; i < legLines.length; i += 2) legs.push({ event, selection: legLines[i], market: legLines[i + 1] })
  return legs
}

// Which bookmaker printed this? Only on unmistakable wording, and only when exactly one
// matches - a wrong guess is worse than leaving the dropdown alone. Names are matched as
// OCR tends to return them (spacing varies); "Money Back: 1" in the header is Paddy
// Power's own "Money Back" token counter, which has no equivalent elsewhere. Returns a
// name from src/lib/bookmakers.js or null.
const BOOKMAKER_CUES = [
  ['Bet365', /bet\s*365/i],
  ['William Hill', /william\s*hill/i],
  ['Paddy Power', /paddy\s*power|money\s*back\s*:\s*\d|\bpower\s*up\b/i],
  ['Sky Bet', /sky\s*bet/i],
  ['Betfair', /betfair/i],
  // William Hill's open-bet card button (no "William Hill" text on it - just the logo).
  ['William Hill', /reuse\s+open\s+selections/i],
  // Bet365's own button wording on the open-bet card (Paddy Power's reads "Reuse these bets").
  ['Bet365', /reuse\s+selections|early\s+payout/i],
  ['Ladbrokes', /ladbrokes/i],
  ['Coral', /\bcoral\b/i],
  ['BetVictor', /bet\s*victor/i],
  ['Betway', /betway/i],
  ['Unibet', /unibet/i]
]

export function detectBookmaker(text) {
  const hits = [...new Set(BOOKMAKER_CUES.filter(([, re]) => re.test(String(text ?? ''))).map(([name]) => name))]
  return hits.length === 1 ? hits[0] : null
}

// Letters/digits OCR swaps for one another on small app text. One substitution at a time keeps a "fix" from
// being a coincidence: a wrong number that happens to satisfy stake x price = returns after a single digit change
// is unlikely, and when two different fixes both work we apply neither.
const DIGIT_CONFUSIONS = { 0: [8, 6, 9], 1: [7], 2: [7], 3: [8], 4: [9], 5: [6, 8], 6: [5, 8, 0], 7: [1], 8: [0, 3, 6, 9], 9: [8, 4, 0] }

function amountVariants(n) {
  const out = new Set()
  const str = n.toFixed(2)
  for (let i = 0; i < str.length; i++) {
    const d = Number(str[i])
    if (Number.isNaN(d)) continue
    for (const alt of DIGIT_CONFUSIONS[d] ?? []) {
      const v = Number(str.slice(0, i) + alt + str.slice(i + 1))
      if (v > 0) out.add(v)
    }
  }
  // "£1000" for "£10.00": a decimal point the OCR dropped.
  if (Number.isInteger(n) && n >= 100) out.add(n / 100)
  return [...out]
}

/**
 * When stake x price doesn't equal the returns the slip itself printed, one of the two amounts was probably misread.
 * Returns the single one-digit repair that makes the sums agree, or null when nothing (or more than one thing) does.
 * @param {{odds: number|null, stake: number|null, returns: number|null}} p
 * @returns {{field: 'stake'|'returns', value: number}|null}
 */
export function reconcileMoney({ odds, stake, returns }) {
  if (!odds || !stake || !returns) return null
  const agrees = (s, r) => Math.abs(r / s - odds) / odds <= 0.01
  if (Math.abs(returns / stake - odds) / odds <= 0.03) return null // already consistent (or just rounding)
  const fixes = []
  for (const s of amountVariants(stake)) if (agrees(s, returns)) fixes.push({ field: 'stake', value: s })
  for (const r of amountVariants(returns)) if (agrees(stake, r)) fixes.push({ field: 'returns', value: r })
  return fixes.length === 1 ? fixes[0] : null
}

export function parseSlipText(rawText) {
  // OCR often reads the decimal point in a money amount as a space ("Returns £47 50"). Left alone that became £47 and then
  // dragged the slip's printed odds down to match. Only at the end of a line, so "£10 20 legs" style text is untouched.
  const text = String(rawText ?? '').replace(/(£\s*\d+)[ \t](\d{2})[ \t]*$/gm, '$1.$2')
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  // A racing slip's printed date ("Placed: 09/08/2026 14:32") and an
  // each-way term ("1/4 odds, 3 places") both match the same N/N shape as
  // a real fractional price, and the date usually sits above the price on
  // the slip - so taking the first match blindly was picking up "09/08"
  // (-> a nonsense "2.13") instead of the actual "5/2" further down. Walk
  // every candidate and skip the ones a real price fraction never looks
  // like: a third "/YY" segment right after it (a date), the word "odds"
  // right after it (an each-way term), or a date/time word right before it.
  let odds = null
  let oddsSource = null // where the price came from, so the review card knows how far to trust it
  let oddsFromTotal = false // a price the slip printed for the WHOLE bet, as opposed to a single leg's
  let oddsPrintedDecimal = false // a decimal price the slip printed as such (4.75): exact, unlike a rounded fraction
  // An accumulator lists every leg's price; the one that matters is the labelled total.
  const totalLine = lines.find((l) => /(?:total|combined|acca|accumulator)\s+odds/i.test(l))
  if (totalLine) {
    const frac = totalLine.match(/(\d{1,4})\s*\/\s*(\d{1,3})/)
    const dec = totalLine.match(/(\d{1,4}\.\d{1,2})\b/)
    if (frac && Number(frac[1]) > 0 && Number(frac[2]) > 0) odds = Math.round((1 + Number(frac[1]) / Number(frac[2])) * 100) / 100
    else if (dec && Number(dec[1]) > 1) {
      odds = Number(dec[1])
      oddsPrintedDecimal = true
    }
    oddsFromTotal = odds !== null
    if (oddsFromTotal) oddsSource = 'total'
  }
  // A bet-type header carries the bet's own price, and when it was boosted the old price is printed
  // struck-through before the new one - so the LAST price on that line is the real one.
  const HEADER = /^(accumulator|treble|double|trixie|patent|yankee|lucky\s*\d+|\d+-?fold|bet\s*builder)\b/i
  const headerLine = lines.find((l) => HEADER.test(l) && /\d\s*\/\s*\d/.test(l))
  const isAccumulator = lines.some((l) => /^(accumulator|treble|double|trixie|\d+-?fold)\b/i.test(l))
  if (odds === null && headerLine) {
    const prices = [...headerLine.matchAll(FRACTION_RE)]
    const last = prices[prices.length - 1]
    if (last && Number(last[1]) > 0 && Number(last[2]) > 0) odds = Math.round((1 + Number(last[1]) / Number(last[2])) * 100) / 100
    oddsFromTotal = odds !== null
    if (oddsFromTotal) oddsSource = 'header'
  }
  for (const fractionMatch of odds === null ? text.matchAll(FRACTION_RE) : []) {
    const after = text.slice(fractionMatch.index + fractionMatch[0].length, fractionMatch.index + fractionMatch[0].length + 8)
    const before = text.slice(Math.max(0, fractionMatch.index - 15), fractionMatch.index)
    if (/^\s*\/\s*\d/.test(after)) continue
    if (/^\s*odds\b/i.test(after)) continue
    if (/(placed|date|time)\s*:?\s*$/i.test(before)) continue
    const num = Number(fractionMatch[1])
    const den = Number(fractionMatch[2])
    if (num > 0 && den > 0) {
      odds = Math.round((1 + num / den) * 100) / 100
      oddsSource = 'first-price'
      break
    }
  }
  if (odds === null) {
    const decimalMatch = text.match(DECIMAL_ODDS_RE)
    if (decimalMatch && Number(decimalMatch[1]) > 1) {
      odds = Number(decimalMatch[1])
      oddsSource = 'first-price'
      oddsPrintedDecimal = true
    }
  }

  // Stake, in the three layouts bookmaker apps use:
  //   1. "Stake: £20.00"                        (label and amount together)
  //   2. "Stake   Potential Returns" then       (labels on one line, amounts on
  //      "£5.00   £27.50" on the next            the next - Bet365's My Bets)
  //   3. just a "£10.00" somewhere
  // Cash-out and returns figures are never the stake, so the plain-£ fallback
  // skips those lines.
  let stake = null
  let stakeSource = null
  let returns = null
  const stakeMatch = text.match(STAKE_RE)
  if (stakeMatch && Number(stakeMatch[1]) > 0) {
    stake = Number(stakeMatch[1])
    stakeSource = 'label'
  }
  for (let i = 0; i < lines.length - 1; i++) {
    const labelLine = lines[i]
    if (!/\bstake\b|bet\s+amount/i.test(labelLine) || /£/.test(labelLine)) continue
    // The line under the labels must be the amounts row, not the "Boosted £13.26" / "Cash Out £5.00" one
    // (the real amounts row is sometimes unreadable, and these are the next lines down).
    if (/boost|power\s*up|cash\s*out/i.test(lines[i + 1])) continue
    const amounts = [...lines[i + 1].matchAll(/£\s*(\d+(?:\.\d{1,2})?)/g)].map((m) => Number(m[1]))
    if (!amounts.length) continue
    const stakePos = labelLine.search(/\bstake\b|bet\s+amount/i)
    // Bookmakers call the payout "Returns", "To Return", "Potential Returns", "Possible Winnings"...
    const returnsPos = labelLine.search(/return|winnings/i)
    const stakeIsFirst = returnsPos === -1 || stakePos < returnsPos
    const mapped = stakeIsFirst ? amounts[0] : amounts[1]
    if (mapped != null && stake === null) {
      stake = mapped
      stakeSource = 'row'
    }
    const returnsAmount = stakeIsFirst ? amounts[1] : amounts[0]
    if (returnsAmount != null) returns = returnsAmount
    break
  }
  // Receipts put it on one line: "Potential returns: £22.85", "Returns: £55.07".
  if (returns === null) {
    const r = text.match(/(?:potential\s+returns?|to\s+return|possible\s+winnings|\breturns?)[^\d\n£]{0,6}£\s*(\d+(?:\.\d{1,2})?)/i)
    if (r) returns = Number(r[1])
  }
  // Last resort: a lone "£10.00" somewhere. Never trust it on a multi-bet LIST screen
  // (a bookmaker's "My Bets" page prints the account balance up top - the stake isn't on
  // it at all), on a line about balances/bonuses, or in the header area of a long screen.
  const accaLegs = parseAccaLegs(lines)
  const foldHeaderMatch = lines.map((l) => l.match(FOLD_HEADER)).find(Boolean)
  const foldCount = foldHeaderMatch ? (foldHeaderMatch[2] ? Number(foldHeaderMatch[2]) : (FOLD_COUNT[String(foldHeaderMatch[3]).toLowerCase()] ?? null)) : null
  const foldLegs = !accaLegs.length && foldHeaderMatch ? parseFoldLegs(lines).filter((l) => l.event) : []
  const pricedLegs = accaLegs.length ? accaLegs : foldLegs.length >= 2 || (foldLegs.length === 1 && foldCount === 1) ? foldLegs : []
  let legs = pricedLegs.length >= 2 ? pricedLegs.map(({ event, market, selection }) => ({ event, market, selection })) : parseLegs(lines)
  // A bet builder whose markets the wording-based reader didn't recognise: read it by its layout instead.
  const builderCount = Number(lines.map((l) => l.match(/^bet\s*builder\s*\((\d+)\s*legs?\)/i)).find(Boolean)?.[1] ?? 0)
  if (builderCount > 1 && legs.length < builderCount) {
    const byLayout = parseBuilderLegs(lines)
    if (byLayout.length > legs.length) legs = byLayout
  }
  // Bet365's card: the price sits in the header and the leg count isn't printed at all.
  if (legs.length < 2 && !builderCount) {
    const byHeader = parseBuilderLegsNoCount(lines)
    if (byHeader.length > legs.length) legs = byHeader
    // Its first line states the stake outright ("£10.00 Bet Builder"), like a fold's header does.
    const stakeHeader = byHeader.length >= 2 && stake === null ? lines.map((l) => l.match(/^£\s*(\d+(?:\.\d{1,2})?)\s+bet\s*builder\b/i)).find(Boolean) : null
    if (stakeHeader) {
      stake = Number(stakeHeader[1])
      stakeSource = 'fold'
    }
  }
  // A fold's card has no total price, and its first printed price is just leg one's: multiply them.
  if (foldHeaderMatch) {
    stake = Number(foldHeaderMatch[1]) // the header states it outright
    stakeSource = 'fold'
  }
  if (foldLegs.length >= 2) {
    odds = Math.round(foldLegs.reduce((acc, l) => acc * l.price, 1) * 100) / 100
    oddsSource = 'legs'
  } else if (foldHeaderMatch && (foldCount ?? 1) > 1) {
    odds = null // a multi cut off after one leg: that leg's price is not the bet's price
    oddsSource = null
  }
  // An accumulator read leg by leg whose own total price wasn't readable: the first price in the text is only leg
  // one's, so multiply the legs' prices (the returns/stake check below then pins it to the slip's own figure).
  if (accaLegs.length >= 2 && !oddsFromTotal) {
    odds = Math.round(accaLegs.reduce((acc, l) => acc * l.price, 1) * 100) / 100
    oddsSource = 'legs'
  }
  if (stake === null && legs.length < 2) {
    const plainIdx = lines.findIndex(
      (l, i) =>
        /£\s*\d/.test(l) &&
        !/cash\s*out|return|winnings|balance|money\s*back|free\s*bet|bonus|credit|deposit|boost|power\s*up|my\s*bets/i.test(l) &&
        !(i < 3 && lines.length >= 8)
    )
    const currencyMatch = plainIdx >= 0 ? lines[plainIdx].match(CURRENCY_RE) : null
    if (currencyMatch) {
      stake = Number(currencyMatch[1])
      stakeSource = 'plain'
    }
  }
  // Stake, returns and price are tied together by arithmetic: when they disagree, one number is a misread
  // digit, and exactly one single-digit fix may repair it.
  let moneyFixed = null
  if (!/each[\s-]?way|\be\/w\b|free\s*bet|boost|power\s*up/i.test(text)) {
    const fix = reconcileMoney({ odds, stake, returns })
    if (fix) {
      moneyFixed = fix.field
      if (fix.field === 'stake') stake = fix.value
      else returns = fix.value
    }
  }
  // A price we couldn't read can often be recovered from stake + returns.
  if (odds === null && stake && returns && returns > stake) {
    odds = Math.round((returns / stake) * 100) / 100
    oddsSource = 'money'
  }
  // A printed price is rounded (and a boosted one more so): "1.28/1" on a £10 stake returns £22.85, not
  // £22.80. When the slip's own stake and returns agree with the price to within 2%, trust the money. Not for a decimal
  // price the slip printed itself (4.75 is 4.75): there a returns figure that is slightly off is the misread, and
  // overwriting the odds with it put a wrong number on screen with a green tick.
  else if (odds !== null && !oddsPrintedDecimal && stake && returns && returns > stake && !/each[\s-]?way|\be\/w\b/i.test(text)) {
    const implied = returns / stake
    if (Math.abs(implied - odds) / odds <= 0.02) odds = Math.round(implied * 1000) / 1000
  }

  // Selection / market / event, for the common "selection line with its price
  // at the end, then 'Market - Event' underneath" layout:
  //   Bruno Silva by KO/TKO   9/2
  //   Method of Victory - Bruno Silva v Jafel Filho
  // Only the first few lines are considered, and only when the price is really
  // the trailing token, so a stray fraction mid-sentence can't be mistaken for it.
  let selection = null
  let market = null
  let event = null
  const PRICE_AT_END = /^(.{3,}?)\s+(\d{1,3}\s*\/\s*\d{1,3}|\d{1,3}\.\d{1,2})$/
  for (let i = 0; i < Math.min(lines.length, 4); i++) {
    const m = lines[i].match(PRICE_AT_END)
    if (!m) continue
    selection = m[1].trim()
    const next = lines[i + 1] ?? ''
    const dash = next.match(/^(.+?)\s+[-–—]\s+(.+)$/)
    if (dash) {
      market = dash[1].trim()
      event = dash[2].trim()
    } else if (/\sv(?:s)?\.?\s/i.test(next)) {
      event = next.trim()
    }
    break
  }

  // Sport, only on unmistakable wording - a wrong guess is worse than leaving the
  // dropdown alone. Fight-only markets (method of victory, KO/TKO, round betting)
  // -> UFC; a horse-race "each way" -> racing. Boxing shares the fight wording, so
  // the user can flip it; both beat the form defaulting to Football for a fight.
  let sport = null
  // Boxing-only wording first: a DQ result, jab / punch counts, scoring on points. "KO/TKO" and "Method of Victory" alone
  // are shared with UFC, which stays the default for a fight.
  if (/\bDQ\b|\bjabs?\b|punches landed|power punches|body punches|points decision|\bon points\b/i.test(text)) sport = 'boxing'
  else if (/method of victory|ko\s*\/\s*tko|round betting|fight result|bout betting|\bufc\b|\bmma\b/i.test(text)) sport = 'ufc'
  else if (/each[\s-]?way|\be\/w\b/i.test(text)) sport = 'racing'

  // If the legs' own prices don't multiply to the slip's total, a leg is probably off-screen (a long
  // slip needs two screenshots) - say so rather than silently logging a short accumulator.
  let legsMismatch = false
  if (accaLegs.length && odds) {
    const product = accaLegs.reduce((acc, l) => acc * l.price, 1)
    legsMismatch = Math.abs(product / odds - 1) > 0.06
  }
  // "4 Fold" but fewer legs read: the rest are off-screen (or unreadable).
  if (foldLegs.length >= 2 && foldCount && foldLegs.length !== foldCount) legsMismatch = true
  const firstFold = foldLegs[0] ?? parseFoldLegs(lines)[0]
  if (foldHeaderMatch && !legs.length && firstFold) {
    event = event ?? (firstFold.event || null)
    market = market ?? firstFold.market
    selection = selection ?? firstFold.selection
  }

  // What was read confidently and what deserves a second look - the sheet shows this as a short review card.
  const noMoneyMaths = /each[\s-]?way|\be\/w\b|free\s*bet/i.test(text)
  const moneyAgrees = !noMoneyMaths && odds && stake && returns && returns > stake ? Math.abs(returns / stake - odds) / odds <= (oddsPrintedDecimal ? 0.005 : 0.02) : null
  const priceCount = (text.match(FRACTION_RE) ?? []).length
  /** @type {{field: 'odds'|'stake'|'money'|'legs', level: 'ok'|'check'|'missing', note: string}[]} */
  const checks = []
  if (odds === null) checks.push({ field: 'odds', level: 'missing', note: "Couldn't read the odds - type them in" })
  else if (oddsSource === 'first-price' && moneyAgrees !== true && (priceCount > 1 || legs.length > 1)) checks.push({ field: 'odds', level: 'check', note: "Took the first price on the slip - check it's the bet's own price" })
  else checks.push({ field: 'odds', level: 'ok', note: '' })
  if (stake === null) checks.push({ field: 'stake', level: 'missing', note: "Couldn't read the stake - type it in" })
  else if (stakeSource === 'plain') checks.push({ field: 'stake', level: 'check', note: 'Best guess for the stake - check it' })
  else checks.push({ field: 'stake', level: 'ok', note: '' })
  if (moneyFixed) checks.push({ field: 'money', level: 'ok', note: `Fixed a misread ${moneyFixed === 'stake' ? 'stake' : 'returns figure'} using the slip's own maths` })
  else if (moneyAgrees === false) checks.push({ field: 'money', level: 'check', note: `Stake x odds doesn't match the £${returns} return on the slip - one of them may be misread` })
  return { checks, moneyConfirmed: moneyAgrees === true, returns, foldCount, odds, stake, selection, market, event, sport, legs, accumulator: (isAccumulator && accaLegs.length > 0) || (foldLegs.length >= 2 && (foldCount ?? 2) > 1), legsMismatch, bookmaker: detectBookmaker(text), lines }
}

// Turns a flat list of scanned legs into separate bets: legs sharing an event belong
// to one bet (a bet builder), each new event is its own bet. A bookmaker "My Bets"
// list prints one card per bet, so this is the shape that matches what the user holds.
export function groupLegsByEvent(legs) {
  const bets = []
  for (const leg of legs ?? []) {
    const last = bets[bets.length - 1]
    if (last && last.event === leg.event) last.legs.push({ market: leg.market, selection: leg.selection })
    else bets.push({ event: leg.event, legs: [{ market: leg.market, selection: leg.selection }] })
  }
  return bets
}
