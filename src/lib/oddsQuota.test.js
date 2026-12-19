import test from 'node:test'
import assert from 'node:assert/strict'
import { creditsRemaining, creditsTooLow, MIN_CREDITS_TO_FETCH } from './oddsQuota.js'

const reply = (headers) => async () => ({ headers: { get: (k) => headers[k.toLowerCase()] ?? null } })

test('reads the credits left from the provider header', async () => {
  assert.equal(await creditsRemaining('k', reply({ 'x-requests-remaining': '312' })), 312)
  assert.equal(await creditsRemaining('k', reply({ 'x-requests-remaining': '0' })), 0)
})

test('an unreadable answer is "unknown", never a number', async () => {
  assert.equal(await creditsRemaining('k', reply({})), null)
  assert.equal(await creditsRemaining('k', reply({ 'x-requests-remaining': 'lots' })), null)
  assert.equal(await creditsRemaining('k', async () => { throw new Error('offline') }), null)
})

test('skips only when the balance is known and nearly gone - unknown carries on', () => {
  assert.equal(creditsTooLow(MIN_CREDITS_TO_FETCH - 1), true)
  assert.equal(creditsTooLow(0), true)
  assert.equal(creditsTooLow(MIN_CREDITS_TO_FETCH), false)
  assert.equal(creditsTooLow(null), false)
})
