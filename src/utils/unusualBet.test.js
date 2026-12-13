import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unusualBetMessage } from './unusualBet.js'

test('normal bets are not flagged', () => {
  assert.equal(unusualBetMessage({ stake: 10, odds: 2.5 }), null)
  assert.equal(unusualBetMessage({ stake: 999.99, odds: 199.9 }), null)
  assert.equal(unusualBetMessage({ stake: null, odds: 3 }), null)
})

test('a very large stake asks first', () => {
  assert.match(unusualBetMessage({ stake: 5000, odds: 2 }), /£5,000 is a big stake/)
})

test('very long odds ask first', () => {
  assert.match(unusualBetMessage({ stake: 10, odds: 250 }), /very long shot/)
})

test('both together says so once', () => {
  assert.match(unusualBetMessage({ stake: 2000, odds: 300 }), /huge bet/)
})
