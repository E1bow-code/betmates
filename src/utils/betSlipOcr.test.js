import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSlipText, groupLegsByEvent, detectBookmaker } from './betSlipOcr.js'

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

test('parseSlipText is safe on empty or unrecognisable input', () => {
  assert.deepEqual(parseSlipText(''), { odds: null, stake: null, selection: null, market: null, event: null, sport: null, legs: [], accumulator: false, legsMismatch: false, bookmaker: null, lines: [] })
  assert.deepEqual(parseSlipText(null), { odds: null, stake: null, selection: null, market: null, event: null, sport: null, legs: [], accumulator: false, legsMismatch: false, bookmaker: null, lines: [] })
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
