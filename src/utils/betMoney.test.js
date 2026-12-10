import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isFreeBet, atRisk, betProfit, withoutFreeBet } from './betMoney.js'
import { computeStats } from './trackerStats.js'

const bet = (status, free, stake = 10, ret = 25) => ({ status, stake, potentialReturn: ret, selections: [{ odds: 2.5, ...(free ? { freeBet: true } : {}) }] })

test('a normal bet: win pays winnings, loss costs the stake', () => {
  assert.equal(betProfit(bet('won')), 15)
  assert.equal(betProfit(bet('lost')), -10)
  assert.equal(betProfit(bet('void')), 0)
  assert.equal(atRisk(bet('won')), 10)
})

test('a free bet: win pays the same winnings, loss costs nothing, none of it is your money', () => {
  assert.equal(isFreeBet(bet('won', true)), true)
  assert.equal(betProfit(bet('won', true)), 15)
  assert.equal(betProfit(bet('lost', true)), 0)
  assert.equal(atRisk(bet('lost', true)), 0)
})

test('tracker stats: free bet stake is not counted as staked, and a free loss does not hurt ROI', () => {
  const s = computeStats([bet('won', false), bet('lost', true), bet('lost', false)])
  assert.equal(s.staked, 20) // the free £10 isn't yours
  assert.equal(s.profit, 5) // +15 - 10 + 0
  assert.equal(s.roi, 25)
  assert.equal(s.decidedCount, 3) // still a settled result for streaks/win-rate
})

test('logging a free bet again makes a normal bet', () => {
  const sel = withoutFreeBet(bet('lost', true).selections)
  assert.equal(sel[0].freeBet, undefined)
  assert.equal(sel[0].odds, 2.5)
})
