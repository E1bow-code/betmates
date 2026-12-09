import test from 'node:test'
import assert from 'node:assert/strict'
import { weeklyWinner } from './weeklyWinner.js'

const now = () => new Date().toISOString()
const bet = (userId, status, stake, potentialReturn) => ({ userId, status, stake, potentialReturn, settledAt: now(), stakeHidden: false })
const names = { a: 'Alex', b: 'Ben', c: 'Cal' }

test('weeklyWinner crowns the member with the most profit this week', () => {
  const posts = [bet('a', 'won', 10, 30), bet('b', 'won', 10, 15), bet('c', 'lost', 10, 0)]
  const w = weeklyWinner(posts, names)
  assert.equal(w.name, 'Alex')
  assert.equal(w.profit, 20)
  assert.equal(w.runnerUp.name, 'Ben')
})

test('weeklyWinner gives no card when the best result is a loss', () => {
  assert.equal(weeklyWinner([bet('a', 'lost', 10, 0), bet('b', 'lost', 5, 0)], names), null)
})

test('weeklyWinner needs at least two people settled in the window', () => {
  assert.equal(weeklyWinner([bet('a', 'won', 10, 30)], names), null)
})

test('weeklyWinner ignores bets settled outside the week', () => {
  const old = { ...bet('a', 'won', 10, 100), settledAt: new Date(Date.now() - 20 * 86400000).toISOString() }
  assert.equal(weeklyWinner([old, bet('b', 'won', 10, 15)], names), null)
})

test('weeklyWinner tolerates empty input', () => {
  assert.equal(weeklyWinner([], names), null)
  assert.equal(weeklyWinner(undefined, undefined), null)
})
