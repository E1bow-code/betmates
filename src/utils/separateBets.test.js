import test from 'node:test'
import assert from 'node:assert/strict'
import { setBetEvent, setBetLeg, removeBetLeg, splitBetLeg, canMergeUp, mergeBetUp, separateBetsProblem } from './separateBets.js'

const bet = (event, legs, odds = '', stake = '') => ({ event, legs: legs.map(([market, selection]) => ({ market, selection })), odds, stake })
const two = () => [bet('Arsenal v Chelsea', [['Match Result', 'Arsenal'], ['Total Corners', 'Over 9.5']], '3.2', '10'), bet('Spurs v Everton', [['BTTS', 'Yes']], '1.8', '5')]

test('every field of a card can be corrected', () => {
  let b = setBetEvent(two(), 1, 'Spurs v Fulham')
  b = setBetLeg(b, 0, 1, 'selection', 'Over 10.5')
  assert.equal(b[1].event, 'Spurs v Fulham')
  assert.equal(b[0].legs[1].selection, 'Over 10.5')
  assert.equal(b[0].legs[0].selection, 'Arsenal') // the others are untouched
})

test('a leg can be split out of a bet builder into its own bet on the same match', () => {
  const b = splitBetLeg(two(), 0, 1)
  assert.equal(b.length, 3)
  assert.deepEqual(b[0].legs.map((l) => l.selection), ['Arsenal'])
  assert.equal(b[0].odds, '3.2') // the original card keeps its price and stake
  assert.deepEqual(b[1], { event: 'Arsenal v Chelsea', legs: [{ market: 'Total Corners', selection: 'Over 9.5' }], odds: '', stake: '' })
  assert.equal(b[2].event, 'Spurs v Everton')
  assert.equal(splitBetLeg(b, 1, 0).length, 3) // a single-selection bet has nothing to split
})

test('two cards on the same match can be combined, but not two different matches', () => {
  const same = splitBetLeg(two(), 0, 1)
  assert.equal(canMergeUp(same, 1), true)
  assert.equal(canMergeUp(same, 2), false)
  assert.equal(canMergeUp(same, 0), false)
  const merged = mergeBetUp(same, 1)
  assert.equal(merged.length, 2)
  assert.equal(merged[0].legs.length, 2)
  assert.equal(merged[0].odds, '3.2')
  assert.equal(mergeBetUp(two(), 1).length, 2) // different matches: unchanged
})

test('removing the last selection removes the bet', () => {
  assert.equal(removeBetLeg(two(), 0, 0)[0].legs.length, 1)
  const gone = removeBetLeg(two(), 1, 0)
  assert.equal(gone.length, 1)
  assert.equal(gone[0].event, 'Arsenal v Chelsea')
})

test('saving is blocked, with a reason, until every card is complete', () => {
  assert.equal(separateBetsProblem(two()), null)
  assert.match(separateBetsProblem(setBetEvent(two(), 1, '  ')), /Bet 2 needs an event/)
  assert.match(separateBetsProblem(setBetLeg(two(), 0, 0, 'selection', '')), /Bet 1 .*missing/)
  assert.equal(separateBetsProblem([]), null)
})
