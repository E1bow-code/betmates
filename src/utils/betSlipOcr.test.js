import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSlipText } from './betSlipOcr.js'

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
  assert.deepEqual(parseSlipText(''), { odds: null, stake: null, selection: null, market: null, event: null, sport: null, lines: [] })
  assert.deepEqual(parseSlipText(null), { odds: null, stake: null, selection: null, market: null, event: null, sport: null, lines: [] })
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
