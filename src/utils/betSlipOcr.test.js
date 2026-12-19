import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSlipText, reconcileMoney, groupLegsByEvent, detectBookmaker } from './betSlipOcr.js'

test('parseSlipText reads decimal odds and a labelled stake', () => {
  const result = parseSlipText('Arsenal v Chelsea\nMatch Result\nOdds 2.50\nStake £10.00\nReturns £25.00')
  assert.equal(result.odds, 2.5)
  assert.equal(result.stake, 10)
})

test('parseSlipText reads fractional odds', () => {
  const result = parseSlipText('Man City to win\n5/2\nStake: £20')
  assert.equal(result.odds, 3.5)
  assert.equal(result.stake, 20)
})

test('parseSlipText falls back to a bare currency amount for stake', () => {
  const result = parseSlipText('Selection\n11/4\n£15.00')
  assert.equal(result.odds, 3.75)
  assert.equal(result.stake, 15)
})

test('parseSlipText does not mistake a stake for the odds', () => {
  const result = parseSlipText('Some selection\n£10.00 stake')
  assert.equal(result.odds, null)
  assert.equal(result.stake, 10)
})

test('parseSlipText skips a printed date instead of reading it as odds', () => {
  const result = parseSlipText('Placed: 09/08/2026 14:32\nThunder Chaser to win\n5/2\nStake £10.00')
  assert.equal(result.odds, 3.5)
  assert.equal(result.stake, 10)
})

test('parseSlipText skips an each-way term instead of reading it as odds', () => {
  const result = parseSlipText('Thunder Chaser each way\n1/4 odds, 3 places\n9/2\nStake £10.00')
  assert.equal(result.odds, 5.5)
})

const EMPTY_CHECKS = [
  { field: 'odds', level: 'missing', note: "Couldn't read the odds - type them in" },
  { field: 'stake', level: 'missing', note: "Couldn't read the stake - type it in" }
]

test('parseSlipText is safe on empty or unrecognisable input', () => {
  assert.deepEqual(parseSlipText(''), { checks: EMPTY_CHECKS, moneyConfirmed: false, returns: null, odds: null, stake: null, selection: null, market: null, event: null, sport: null, legs: [], foldCount: null, accumulator: false, legsMismatch: false, bookmaker: null, lines: [] })
  assert.deepEqual(parseSlipText(null), { checks: EMPTY_CHECKS, moneyConfirmed: false, returns: null, odds: null, stake: null, selection: null, market: null, event: null, sport: null, legs: [], foldCount: null, accumulator: false, legsMismatch: false, bookmaker: null, lines: [] })
  const result = parseSlipText('just some random text with no numbers')
  assert.equal(result.odds, null)
  assert.equal(result.stake, null)
})

// A real Bet365 "My Bets" screenshot, as the in-browser OCR actually returned it.
const BET365_MY_BETS = `Bruno Silva by KO/TKO 9/2
Method of Victory - Bruno Silva v Jafel Filho
16:15 Today
Stake Potential Returns
£5.00 £27.50
Cash Out £5.00 B
© Add to betslip Bet ID: 0/16812467/0000422`

test('reads a Bet365 My Bets card: price, stake on the line below its label, selection/market/event', () => {
  const out = parseSlipText(BET365_MY_BETS)
  assert.equal(out.odds, 5.5)
  assert.equal(out.stake, 5) // not the identical-looking "Cash Out £5.00"
  assert.equal(out.selection, 'Bruno Silva by KO/TKO')
  assert.equal(out.market, 'Method of Victory')
  assert.equal(out.event, 'Bruno Silva v Jafel Filho')
  assert.equal(out.sport, 'ufc')
})

test('does not guess a sport from an ordinary football slip', () => {
  assert.equal(parseSlipText('Arsenal to win 2/1\nMatch Result - Arsenal v Chelsea\nStake £10.00').sport, null)
})

test('stake label/amount layout still works when the amount is not first', () => {
  const out = parseSlipText('Potential Returns Stake\n£27.50 £5.00\n9/2')
  assert.equal(out.stake, 5)
})

test('recovers missing odds from stake and returns', () => {
  const out = parseSlipText('Arsenal to win\nStake Potential Returns\n£10.00 £25.00')
  assert.equal(out.odds, 2.5)
})

test('cash-out and returns amounts are never taken as the stake', () => {
  assert.equal(parseSlipText('Cash Out £5.00\nPotential Returns £20.00').stake, null)
})

// Wording other bookmakers use (plausible layouts, not captured screenshots).
test('understands "Total Stake" with "To Return" amounts on the next line', () => {
  const out = parseSlipText('Arsenal to win 5/2\nTotal Stake To Return\n£10.00 £35.00')
  assert.equal(out.stake, 10)
  assert.equal(out.odds, 3.5)
})

test('understands "Possible Winnings" and "Bet Amount"', () => {
  const out = parseSlipText('Draw 11/4\nBet Amount £8.00\nPossible Winnings £30.00')
  assert.equal(out.stake, 8)
})

test('an accumulator uses the labelled total odds, not the first leg', () => {
  const out = parseSlipText('Arsenal to win 1/2\nChelsea to win 3/1\nSpurs to win 2/1\nTotal Odds 13/1\nStake £5.00')
  assert.equal(out.odds, 14)
  assert.equal(out.stake, 5)
})

// A Paddy Power "My Bets" list, as read from a real screenshot: no odds or stake
// anywhere on it, just the account balance up top and the selections.
const PP_LIST = [
  '18:48', 'PP.', '£3.00', 'Money Back: 1', 'Open', 'Settled', 'Need help?',
  'Lincoln v Stoke', 'Starting in 56 minutes', 'Yes', 'Both Teams To Score',
  'Barrow v Tamworth FC', 'Starting in 56 minutes', 'Yes', 'Both Teams To Score',
  'Yeovil v Wealdstone', 'Starting in 56 minutes', 'Yes', 'Both Teams To Score',
  'Liverpool v Porto', '20:00 Today', 'Yes', 'Both Teams To Score', 'Liverpool', 'Match Odds',
  'Southampton v Burnley', '20:00 Today', 'Yes', 'Both Teams To Score',
  'Find', 'My Bets 5', 'Blackjack', 'Roulette', 'Gaming'
].join('\n')

test('parseSlipText reads every selection from a bookmaker "My Bets" list', () => {
  const { legs } = parseSlipText(PP_LIST)
  assert.equal(legs.length, 6)
  assert.deepEqual(legs[0], { event: 'Lincoln v Stoke', selection: 'Yes', market: 'Both Teams To Score' })
  // A bet builder: two selections under the one event.
  assert.deepEqual(legs[3], { event: 'Liverpool v Porto', selection: 'Yes', market: 'Both Teams To Score' })
  assert.deepEqual(legs[4], { event: 'Liverpool v Porto', selection: 'Liverpool', market: 'Match Odds' })
  assert.equal(legs[5].event, 'Southampton v Burnley')
})

test('parseSlipText does not read page furniture as selections', () => {
  const { legs } = parseSlipText(PP_LIST)
  assert.ok(!legs.some((l) => /find|blackjack|roulette|gaming|my bets/i.test(`${l.selection} ${l.market}`)))
})

test('parseSlipText never takes an account balance as the stake on a list screen', () => {
  const result = parseSlipText(PP_LIST)
  assert.equal(result.stake, null)
  assert.equal(result.odds, null)
})

test('parseSlipText ignores a balance line but still finds a labelled stake', () => {
  assert.equal(parseSlipText('Balance £3.00\nSome selection\nStake £5.00').stake, 5)
  assert.equal(parseSlipText('Balance £3.00\nSome selection\n11/4').stake, null)
})

test('parseSlipText gives no legs for a single-selection slip', () => {
  assert.deepEqual(parseSlipText('Bruno Silva by KO/TKO   9/2\nMethod of Victory - Bruno Silva v Jafel Filho\nStake £5.00').legs, [])
})

test('groupLegsByEvent makes one bet per event and keeps a bet builder together', () => {
  const bets = groupLegsByEvent(parseSlipText(PP_LIST).legs)
  assert.equal(bets.length, 5)
  assert.equal(bets[3].event, 'Liverpool v Porto')
  assert.deepEqual(bets[3].legs, [
    { market: 'Both Teams To Score', selection: 'Yes' },
    { market: 'Match Odds', selection: 'Liverpool' }
  ])
  assert.equal(bets[0].legs.length, 1)
  assert.deepEqual(groupLegsByEvent(undefined), [])
})

test('detectBookmaker recognises Paddy Power from its "Money Back" header on a My Bets list', () => {
  assert.equal(parseSlipText(PP_LIST).bookmaker, 'Paddy Power')
  assert.equal(detectBookmaker('Paddy Power\nMy Bets'), 'Paddy Power')
})

test('detectBookmaker reads other bookmakers by name, however the OCR spaces them', () => {
  assert.equal(detectBookmaker('bet 365\nMy Bets'), 'Bet365')
  assert.equal(detectBookmaker('WILLIAM HILL Bet Slip'), 'William Hill')
  assert.equal(detectBookmaker('Sky Bet Open Bets'), 'Sky Bet')
})

test('detectBookmaker leaves the dropdown alone when unsure or ambiguous', () => {
  assert.equal(detectBookmaker('Arsenal v Chelsea\nStake £10'), null)
  assert.equal(detectBookmaker('Bet365 vs William Hill odds'), null)
  assert.equal(detectBookmaker(undefined), null)
  assert.equal(detectBookmaker('Money Back special offer'), null) // no ": 1" counter
})

// Real OCR output from two Paddy Power screenshots of the same bet-builder (3 legs, boosted).
const PP_BUILDER_CARD = `Bet Builder (3 legs) 1634+ 1.28/1
AC Milan v Sunderland
20:00 Today
AC Milan And Draw
Double Chance
Under 3.5 Goals
Over/Under 3.5 Goals
Over 3.5 Corners
Home Total Corners 3.5
Stake Potential Returns
£10.00 £22.85
Power up Boosted £2.57
Cash Out £10.00 B
© Add to betslip Bet ID: 0/16812467/0000462
`
const PP_BUILDER_RECEIPT = `14:28 wl Teo
« PP 1 ®
° © Money Back: 1
® Nice one! Your bet’s on
Total stake: £10.00
Promotion used: ‘Power Up
Boosted £2.57
VV Hide the bet receipt
BET BUILDER
Bet Builder (3 legs) 1.28/1
AC Milan v Sunderland
AC Milan And Draw - Double Chance
Under 3.5 Goals - Over/Under 3.5 Goals
Over 3.5 Corners - Home Total Corners 3.5
Stake: £10.00
Potential returns: £22.85
Boosted £2.57
FEE D Fancy your bet?
b Post it to The Feed and see who backs it too.
Reuse these bets
Close Bet Receipt
`

for (const [name, text] of [['bet card', PP_BUILDER_CARD], ['bet receipt', PP_BUILDER_RECEIPT]]) {
  test(`Paddy Power bet builder ${name}: one bet, three legs, real price and stake`, () => {
    const g = parseSlipText(text)
    // "1.28/1" is 2.28 (not "28/1" = 29); the slip's £22.85 return on £10 pins it to 2.285.
    assert.equal(g.odds, 2.285)
    assert.equal(g.stake, 10)
    assert.equal(g.legs.length, 3)
    assert.deepEqual(g.legs[0], { event: 'AC Milan v Sunderland', selection: 'AC Milan And Draw', market: 'Double Chance' })
    assert.deepEqual(g.legs[1], { event: 'AC Milan v Sunderland', selection: 'Under 3.5 Goals', market: 'Over/Under 3.5 Goals' })
    assert.deepEqual(g.legs[2], { event: 'AC Milan v Sunderland', selection: 'Over 3.5 Corners', market: 'Home Total Corners 3.5' })
    const bets = groupLegsByEvent(g.legs)
    assert.equal(bets.length, 1) // one bet builder, not three bets
    assert.equal(bets[0].legs.length, 3)
  })
}

test('the bet id is not mistaken for a price, and a decimal-numerator price is not read from its tail', () => {
  assert.equal(parseSlipText('Bet Builder 1.28/1\nBet ID: 0/16812467/0000462').odds, 2.28)
  assert.equal(parseSlipText('Selection 3.5/1').odds, 4.5)
})

test('receipt furniture after a leg is not swallowed as a leg', () => {
  const g = parseSlipText('Lincoln v Stoke\nLincoln to win - Match Result\nDraw - Double Chance\nStake: £5.00\nPotential returns: £12.00')
  assert.equal(g.legs.length, 2)
})

// A 6-leg Paddy Power accumulator, as two overlapping screenshots (the second repeats three legs and
// has the stake / returns at the bottom). Text transcribed from the real screenshots.
const ACCA_TOP = `Open Settled Need help?
Accumulator (x1) 26.45/1 29.1/1
Yes 0.52/1
Both Teams To Score - AGF v FC Twente
Starting in 18 minutes
Yes 0.68/1
Both Teams To Score - Hajduk Split v FC
Nordsjaelland
Starting in 18 minutes
Yes 0.6/1
Both Teams To Score - Lyon v Union St
Gilloise
Starting in 18 minutes
Hearts 1.92/1
Result & Both to Score - Hearts v Borac Banja
Luka
Starting in 18 minutes
Yes 0.83/1
Both Teams To Score - Brighton v Monaco
Starting in 18 minutes
`
const ACCA_BOTTOM = `Both Teams To Score - Lyon v Union St
Gilloise
Starting in 17 minutes
Hearts 1.92/1
Result & Both to Score - Hearts v Borac Banja
Luka
Starting in 17 minutes
Yes 0.83/1
Both Teams To Score - Brighton v Monaco
Starting in 17 minutes
Yes 0.38/1
Both Teams To Score - Sint Truiden v Ajax
Starting in 17 minutes
Stake Potential Returns
£5.00 £150.49
Power up Boosted £13.26
Cash Out £5.00
Add to betslip Bet ID
`

test('a long accumulator in two overlapping screenshots reads as one 6-leg bet', () => {
  const g = parseSlipText(ACCA_TOP + '\n' + ACCA_BOTTOM)
  assert.equal(g.accumulator, true)
  assert.equal(g.legs.length, 6) // the three repeated legs are not doubled
  assert.deepEqual(g.legs[3], { event: 'Hearts v Borac Banja Luka', market: 'Result & Both to Score', selection: 'Hearts' })
  assert.deepEqual(g.legs[1], { event: 'Hajduk Split v FC Nordsjaelland', market: 'Both Teams To Score', selection: 'Yes' })
  assert.equal(g.legs[5].event, 'Sint Truiden v Ajax')
  assert.equal(g.stake, 5)
  assert.equal(g.odds, 30.098) // £150.49 / £5 - the boosted price, not the struck-through 26.45/1
  assert.equal(g.legsMismatch, false)
  assert.equal(g.bookmaker, 'Paddy Power')
})

test('only the first screenshot: five legs, flagged as short against the slip total', () => {
  const g = parseSlipText(ACCA_TOP)
  assert.equal(g.legs.length, 5)
  assert.equal(g.odds, 30.1) // 29.1/1, the last (boosted) price on the header
  assert.equal(g.legsMismatch, true)
})

test('a boosted-by figure is never guessed as the stake when the stake box could not be read', () => {
  const g = parseSlipText(ACCA_TOP + '\nStake Potential Returns\nPower up Boosted £13.26\nCash Out £5.00\n')
  assert.equal(g.stake, null)
})

// Bet365's open-bet card. The header and FIRST leg are verbatim from a real screenshot of a 4-fold of NBA
// Money Lines (OCR'd as below); the later legs follow the same pattern, with made-up teams, because the
// screenshot was cut off after the second selection.
const BET365_FOLD = `My Bets £0.06 (1)
Open Live Settled
£5.00 4 Fold
Reuse Selections Share
ORL Magic 5/18 EARLY PAYOUT
Money Line
CHI Bulls Fri 11 Dec
ORL Magic 00:10
MIN Timberwolves 2/9 EARLY PAYOUT
Money Line
DEN Nuggets Fri 11 Dec
MIN Timberwolves 01:10
BOS Celtics 1/5 EARLY PAYOUT
Money Line
BOS Celtics Sat 12 Dec
MIA Heat 00:40
LA Lakers 4/11 EARLY PAYOUT
Money Line
UTA Jazz Sat 12 Dec
LA Lakers 02:10
`

test('Bet365 fold card: stake from the header (not the account balance), legs read, price = legs multiplied', () => {
  const g = parseSlipText(BET365_FOLD)
  assert.equal(g.stake, 5) // not the £0.06 balance next to "My Bets"
  assert.equal(g.legs.length, 4)
  assert.deepEqual(g.legs[0], { event: 'CHI Bulls v ORL Magic', market: 'Money Line', selection: 'ORL Magic' })
  assert.equal(g.accumulator, true)
  assert.equal(g.legsMismatch, false)
  // 1.28 x 1.22 x 1.20 x 1.36 (each 1 + fraction, rounded to 2dp per leg)
  assert.equal(g.odds, Math.round(1.28 * 1.22 * 1.2 * 1.36 * 100) / 100)
  assert.equal(g.bookmaker, 'Bet365')
})

test('Bet365 fold card cut off after two legs: flagged short against "4 Fold"', () => {
  const cut = BET365_FOLD.split('\n').slice(0, 12).join('\n')
  const g = parseSlipText(cut)
  assert.equal(g.legs.length, 2)
  assert.equal(g.legsMismatch, true)
  assert.equal(g.stake, 5)
})

// The real cut-off screenshot, as OCR'd: header + one whole leg + the start of a second with no teams.
test('Bet365 fold cut off mid-second-leg: right stake, no made-up price, first leg filled in', () => {
  const g = parseSlipText(`My Bets £0.06 (1)
O / (open | Live Settled
£5.00 4 Fold
7) Reuse Selections (") Share
© ORL Magic 5/18 | EARLY PAYOUT |
Money Line
~ CHI Bulls Fri 11 Dec
~ ORL Magic 00:10
© MIN Timberwolves 2/9 | EARLY PAYOUT |
Line`)
  assert.equal(g.stake, 5)
  assert.equal(g.odds, null) // 5/18 is leg one's price, not a 4-fold's
  assert.equal(g.foldCount, 4)
  assert.equal(g.event, 'CHI Bulls v ORL Magic')
  assert.equal(g.selection, 'ORL Magic')
})

test('"My Bets £0.06" is never a stake', () => {
  assert.equal(parseSlipText('My Bets £0.06\nOpen Live Settled').stake, null)
})

// A Paddy Power bet builder on a BOXING fight (text as read off the real screenshot): the markets are punch
// stats the wording-based reader doesn't know, so it has to be read by layout and the "(4 legs)" count.
const PP_FURY_JOSHUA = `Bet Builder (4 legs) 35.66/1 39.24/1
Tyson Fury v Anthony Joshua
02:00 Tomorrow
Tyson Fury KO/TKO/DQ
Method of Victory
70+
Tyson Fury Total Jabs Landed
70+
Tyson Fury Power Punches Landed
70+
Tyson Fury Body Punches Landed
Stake Potential Returns
£5.00 £201.18
Power up Boosted £17.86
Add to betslip Bet ID: 0/16812467/0000464`

test('a boxing bet builder with punch-stat markets: all four legs, boxing not UFC, price from the returns', () => {
  const g = parseSlipText(PP_FURY_JOSHUA)
  assert.equal(g.legs.length, 4)
  assert.deepEqual(g.legs[0], { event: 'Tyson Fury v Anthony Joshua', selection: 'Tyson Fury KO/TKO/DQ', market: 'Method of Victory' })
  assert.deepEqual(g.legs[1], { event: 'Tyson Fury v Anthony Joshua', selection: '70+', market: 'Tyson Fury Total Jabs Landed' })
  assert.deepEqual(g.legs[3], { event: 'Tyson Fury v Anthony Joshua', selection: '70+', market: 'Tyson Fury Body Punches Landed' })
  assert.equal(g.sport, 'boxing')
  assert.equal(g.stake, 5)
  assert.equal(g.odds, 40.236) // £201.18 / £5
  assert.equal(groupLegsByEvent(g.legs).length, 1) // one bet
})

test('UFC wording still reads as UFC', () => {
  assert.equal(parseSlipText('Method of Victory\nIslam Makhachev by KO/TKO 9/2').sport, 'ufc')
})

test('a builder leg that starts with "Total" is a market, not furniture', () => {
  const g = parseSlipText('Bet Builder (2 legs) 3.5/1\nArsenal v Chelsea\nOver 8.5\nTotal Corners\nYes\nBoth Teams To Score\nStake: £5.00')
  assert.equal(g.legs.length, 2)
  assert.equal(g.legs[0].market, 'Total Corners')
})

// A William Hill open treble of UFC bouts, as OCR returned it from a real screenshot: stake and returns on one
// line, the price's "/" misread ("4.511"), and each leg = selection + price, market, fixture, date.
const WH_TREBLE = `21:01 wd
My Bets X
Open (3) Settled
Treble(s) (a]
Stake: £10.00 Returns: £55.07 4.511
Charles Oliveira 8/13
Bout Betting
Charles Oliveira v Diego Lopes
13 Dec 03:20
Alex Pereira 6/4
Bout Betting
Alex Pereira v Sergei Pavlovich
13 Dec 03:00
Brandon Moreno 4/11
Bout Betting
Brandon Moreno v Charles Johnson
13 Dec 02:40
Stake: £10.00
Returns: £55.07
1 Share Bet
Bet information v
Reuse Open Selections
`

test('William Hill treble of fights: three legs, one accumulator, the slip\'s own price, William Hill, UFC', () => {
  const g = parseSlipText(WH_TREBLE)
  assert.equal(g.legs.length, 3)
  assert.deepEqual(g.legs[0], { event: 'Charles Oliveira v Diego Lopes', market: 'Bout Betting', selection: 'Charles Oliveira' })
  assert.deepEqual(g.legs[2], { event: 'Brandon Moreno v Charles Johnson', market: 'Bout Betting', selection: 'Brandon Moreno' })
  assert.equal(g.accumulator, true)
  assert.equal(g.stake, 10)
  assert.equal(g.odds, 5.507) // £55.07 / £10 - not leg one's 8/13 (1.62)
  assert.equal(g.sport, 'ufc')
  assert.equal(g.bookmaker, 'William Hill')
  assert.equal(g.legsMismatch, false)
})

test('with no returns figure the treble is priced by multiplying its legs', () => {
  const g = parseSlipText(WH_TREBLE.replace(/Returns: £55.07/g, '').replace(/Stake: £10.00 *\n/g, 'Stake: £10.00\n'))
  assert.equal(g.legs.length, 3)
  // 1.615 x 2.5 x 1.364 = 5.51 (each leg's 1 + fraction, rounded to 2dp first)
  assert.equal(g.odds, Math.round(1.62 * 2.5 * 1.36 * 100) / 100)
})

test('"Stake: £10.00 Returns: £55.07" on one line gives both', () => {
  const g = parseSlipText('Stake: £10.00 Returns: £55.07')
  assert.equal(g.stake, 10)
})

// --- review checks + the slip's own maths ------------------------------------------------------

test('reconcileMoney repairs one misread digit when stake x price disagrees with the printed returns', () => {
  // £10 at 3.5 returns £35 - the OCR read the returns as 85.
  assert.deepEqual(reconcileMoney({ odds: 3.5, stake: 10, returns: 85 }), { field: 'returns', value: 35 })
  // A dropped decimal point: "£1000" for £10.00.
  assert.deepEqual(reconcileMoney({ odds: 3.5, stake: 1000, returns: 35 }), { field: 'stake', value: 10 })
})

test('reconcileMoney leaves consistent, ambiguous and unfixable numbers alone', () => {
  assert.equal(reconcileMoney({ odds: 3.5, stake: 10, returns: 35 }), null)
  assert.equal(reconcileMoney({ odds: 3.5, stake: 10, returns: 35.2 }), null) // rounding, not a misread
  assert.equal(reconcileMoney({ odds: 3.5, stake: 10, returns: 61 }), null) // no single digit fixes it
  assert.equal(reconcileMoney({ odds: null, stake: 10, returns: 35 }), null)
})

test('the review checks say what was read, what is a guess, and what is missing', () => {
  const good = parseSlipText('Arsenal to win 5/2\nStake: £10.00\nReturns: £35.00')
  assert.equal(good.moneyConfirmed, true)
  assert.deepEqual(good.checks.map((c) => c.level), ['ok', 'ok'])

  const guessedStake = parseSlipText('Arsenal v Chelsea\nMatch Result\nArsenal 5/2\nSome words\nWager £10.00 today')
  assert.equal(guessedStake.checks.find((c) => c.field === 'stake').level, 'check')

  const noPrice = parseSlipText('Stake: £10.00')
  assert.equal(noPrice.checks.find((c) => c.field === 'odds').level, 'missing')
})

test('a misread returns figure is repaired and the card says so', () => {
  const r = parseSlipText('Arsenal to win 5/2\nStake: £10.00\nReturns: £85.00')
  assert.equal(r.returns, 35)
  assert.equal(r.odds, 3.5)
  assert.match(r.checks.find((c) => c.field === 'money').note, /Fixed a misread/)
})

test('stake and price that cannot be reconciled raise a check instead of passing silently', () => {
  const r = parseSlipText('Arsenal to win 5/2\nStake: £10.00\nReturns: £61.00')
  assert.equal(r.checks.find((c) => c.field === 'money').level, 'check')
})

// Audit finding: OCR read "Returns £47.50" as "£47 50", the parser took £47, and the 2% "trust the money" rule then
// overwrote the slip's own printed 4.75 with 4.7 - shown with green ticks.
test('a decimal point read as a space does not change the amount or drag the printed odds down', () => {
  const r = parseSlipText('Bet365\nDouble\nTotal odds 4.75\nStake £10.00\nReturns £47 50')
  assert.equal(r.returns, 47.5)
  assert.equal(r.odds, 4.75)
  assert.equal(r.stake, 10)
  assert.equal(r.moneyConfirmed, true)
})

test('a spaced amount only counts at the end of a line', () => {
  const r = parseSlipText('Arsenal to win\nOdds 2.50\nStake £10 20 legs\nReturns £25.00')
  assert.equal(r.stake, 10)
})

test('a printed decimal price is never replaced by a slightly different returns figure', () => {
  // returns misread as £47 (not £47.50): 4.7 is within 2% of 4.75, but the slip printed 4.75
  const r = parseSlipText('Total odds 4.75\nStake £10.00\nReturns £47.00')
  assert.equal(r.odds, 4.75)
  assert.notEqual(r.moneyConfirmed, true) // not shown as a confirmed match
  assert.equal(r.checks.find((c) => c.field === 'money')?.level, 'check')
})

test('a rounded fractional price still follows the slip\'s own returns (unchanged behaviour)', () => {
  const r = parseSlipText('Arsenal to win 1.28/1\nStake: £10.00\nReturns: £22.85')
  assert.equal(r.odds, 2.285)
})

// Bet365's open Bet Builder card, from a real screenshot (a collaborator's): the header carries the price ("21/10") but
// not the number of legs, and the teams + kick-off come AFTER the legs. Two shapes OCR gives for it.
const B365_BUILDER_SPLIT = `£10.00 Bet Builder
Reuse Selections
Share
BET BUILDER 21/10
Result: Bayer Leverkusen
EARLY PAYOUT
Full Time Result
Over 9 Corners
Corners
Ibrahim Maza: 2+ Shots
SUB ON PLAY ON
Player Shots
Afonso Moreira: 1+ Shots on Target
SUB ON PLAY ON
Player Shots on Target
Bayer Leverkusen
Eintracht Frankfurt
Sat 19 Dec
14:30
Stake
To Return
£10.00
£31.00
Cash Out £10.00`
const B365_BUILDER_INLINE = `£10.00 Bet Builder
Reuse Selections Share
© BET BUILDER 21/10
Result: Bayer Leverkusen EARLY PAYOUT
Full Time Result
Over 9 Corners
Corners
Ibrahim Maza: 2+ Shots SUB ON PLAY ON
Player Shots
Afonso Moreira: 1+ Shots on Target SUB ON PLAY ON
Player Shots on Target
Bayer Leverkusen Sat 19 Dec
Eintracht Frankfurt 14:30
Stake To Return
£10.00 £31.00
Cash Out £10.00`

for (const [name, text] of [['teams on their own lines', B365_BUILDER_SPLIT], ['teams beside the kick-off', B365_BUILDER_INLINE]]) {
  test(`Bet365 bet builder (${name}): all four legs, the badges dropped, price and stake read`, () => {
    const r = parseSlipText(text)
    assert.deepEqual(
      r.legs.map((l) => [l.selection, l.market]),
      [
        ['Result: Bayer Leverkusen', 'Full Time Result'],
        ['Over 9 Corners', 'Corners'],
        ['Ibrahim Maza: 2+ Shots', 'Player Shots'],
        ['Afonso Moreira: 1+ Shots on Target', 'Player Shots on Target']
      ]
    )
    assert.ok(r.legs.every((l) => l.event === 'Bayer Leverkusen v Eintracht Frankfurt'))
    assert.equal(r.odds, 3.1)
    assert.equal(r.stake, 10)
    assert.equal(r.bookmaker, 'Bet365')
  })
}

test('Bet365 bet builder: no kick-off to find the teams by, or an odd number of lines, means no legs rather than a guess', () => {
  const noKickoff = B365_BUILDER_SPLIT.replace('Sat 19 Dec\n14:30\n', '')
  assert.deepEqual(parseSlipText(noKickoff).legs, [])
  const odd = B365_BUILDER_SPLIT.replace('Corners\n', '')
  assert.deepEqual(parseSlipText(odd).legs, [])
})

// The same slip exactly as the in-browser OCR returned it (checked by running the real scanner on the screenshot):
// a long selection wrapped onto two lines, crest icons read as stray marks before the team names, and no badges.
const B365_BUILDER_REAL_OCR = `£10.00 Bet Builder
7 Reuse Selections (M Share
© BET BUILDER 21/10
Result: Bayer Leverkusen
Full Time Result
Over 9 Corners
Corners
Ibrahim Maza: 2+ Shots
Player Shots
Afonso Moreira: 1+ Shots on
Target
Player Shots on Target
| °° Bayer Leverkusen Sat 19 Dec
4 Eintracht Frankfurt 14:30
Stake To Return
£10.00 £31.00`

test('Bet365 bet builder, as the real scanner read it: wrapped leg joined, crest noise dropped from the teams', () => {
  const r = parseSlipText(B365_BUILDER_REAL_OCR)
  assert.deepEqual(
    r.legs.map((l) => [l.selection, l.market]),
    [
      ['Result: Bayer Leverkusen', 'Full Time Result'],
      ['Over 9 Corners', 'Corners'],
      ['Ibrahim Maza: 2+ Shots', 'Player Shots'],
      ['Afonso Moreira: 1+ Shots on Target', 'Player Shots on Target']
    ]
  )
  assert.ok(r.legs.every((l) => l.event === 'Bayer Leverkusen v Eintracht Frankfurt'))
  assert.equal(r.odds, 3.1)
  assert.equal(r.stake, 10)
})

// The same slip as a small, compressed copy (a photo sent over WhatsApp) is read with its badges boxed in stray bars.
const B365_BUILDER_SMALL_COPY = `£10.00 Bet Builder
7) Reuse Selections (M Share
© BET BUILDER 21/10
Result: Bayer Leverkusen | EARLY PAYOUT
Full Time Result :
Over 9 Corners
Corners
Ibrahim Maza: 2+ Shots | SUB ON PLAY ON |
Player Shots
Afonso Moreira: 1+ Shots on | SUB ON PLAY ON |
Target
Player Shots on Target
° Bayer Leverkusen Sat 19 Dec
4 Eintracht Frankfurt 14:30
Stake To Return
£10.00 £31.00`

test('Bet365 bet builder, small compressed copy: badges in stray bars and a trailing colon do not break the legs', () => {
  const r = parseSlipText(B365_BUILDER_SMALL_COPY)
  assert.deepEqual(
    r.legs.map((l) => [l.selection, l.market]),
    [
      ['Result: Bayer Leverkusen', 'Full Time Result'],
      ['Over 9 Corners', 'Corners'],
      ['Ibrahim Maza: 2+ Shots', 'Player Shots'],
      ['Afonso Moreira: 1+ Shots on Target', 'Player Shots on Target']
    ]
  )
  assert.ok(r.legs.every((l) => l.event === 'Bayer Leverkusen v Eintracht Frankfurt'))
})
