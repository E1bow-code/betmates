import test from 'node:test'
import assert from 'node:assert/strict'
import { scanScore, worthRetrying, betterReading } from './slipScan.js'

test('a reading that found price and stake outscores one that found neither', () => {
  assert.ok(scanScore({ odds: 3.5, stake: 10, legs: [] }) > scanScore({ odds: null, stake: null, legs: [] }))
  assert.equal(scanScore(null), 0)
})

test('only a reading that missed the price or stake is retried', () => {
  assert.equal(worthRetrying({ odds: 2, stake: 5 }), false)
  assert.equal(worthRetrying({ odds: null, stake: 5 }), true)
  assert.equal(worthRetrying({ odds: 2, stake: null }), true)
})

test('the retry only replaces the first reading when it found more', () => {
  const first = { guess: { odds: 2, stake: null, legs: [] }, text: 'a' }
  assert.equal(betterReading(first, { guess: { odds: 2, stake: 10, legs: [] }, text: 'b' }).text, 'b')
  assert.equal(betterReading(first, { guess: { odds: null, stake: null, legs: [] }, text: 'c' }).text, 'a')
  assert.equal(betterReading(first, { guess: { odds: 2, stake: null, legs: [] }, text: 'd' }).text, 'a') // a tie keeps the first
})
