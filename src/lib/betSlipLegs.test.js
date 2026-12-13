import test from 'node:test'
import assert from 'node:assert/strict'
import { nextLegs, isExclusiveMarket, legKey } from './betSlipLegs.js'

const leg = (event, market, selection, extra = {}) => ({ event, market, selection, odds: 2, ...extra })

test('tapping the same pick again removes it', () => {
  const a = leg('A v B', '1X2', 'A')
  assert.deepEqual(nextLegs([a], a), [])
})

test('a rival outcome of the same market replaces the pick instead of stacking', () => {
  const home = leg('A v B', '1X2', 'A', { marketKey: 'h2h' })
  const draw = leg('A v B', '1X2', 'Draw', { marketKey: 'h2h' })
  assert.deepEqual(nextLegs([home], draw), [draw])
  const over = leg('A v B', 'Over/Under 2.5 Goals', 'Over', { marketKey: 'totals' })
  const under = leg('A v B', 'Over/Under 2.5 Goals', 'Under', { marketKey: 'totals' })
  assert.deepEqual(nextLegs([over], under), [under])
})

test('different markets of one match, and other matches, still combine', () => {
  const win = leg('A v B', '1X2', 'A', { marketKey: 'h2h' })
  const goals = leg('A v B', 'Over/Under 2.5 Goals', 'Over', { marketKey: 'totals' })
  const other = leg('C v D', '1X2', 'C', { marketKey: 'h2h' })
  assert.equal(nextLegs([win], goals).length, 2)
  assert.equal(nextLegs([win, goals], other).length, 3)
})

test('the replacement keeps its place in the slip', () => {
  const a = leg('A v B', '1X2', 'A', { marketKey: 'h2h' })
  const x = leg('C v D', '1X2', 'C', { marketKey: 'h2h' })
  const draw = leg('A v B', '1X2', 'Draw', { marketKey: 'h2h' })
  assert.deepEqual(nextLegs([a, x], draw), [draw, x])
})

test('without a market key the label decides; unknown prop markets still allow several picks', () => {
  assert.equal(isExclusiveMarket(leg('A v B', 'Match Result', 'A')), true)
  assert.equal(isExclusiveMarket(leg('A v B', 'Anytime Goalscorer', 'X')), false)
  const x1 = leg('A v B', 'Anytime Goalscorer', 'X')
  const x2 = leg('A v B', 'Anytime Goalscorer', 'Y')
  assert.equal(nextLegs([x1], x2).length, 2)
  assert.equal(legKey(x1), 'A v B|Anytime Goalscorer|X')
})
