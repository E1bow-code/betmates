import test from 'node:test'
import assert from 'node:assert/strict'
import { popularTier, POPULAR_COPIES, HOT_COPIES } from './popularBet.js'

test('a flame only appears once enough mates have copied the bet', () => {
  assert.equal(popularTier(0), null)
  assert.equal(popularTier(POPULAR_COPIES - 1), null)
  assert.deepEqual(popularTier(POPULAR_COPIES), { level: 1, label: 'Popular' })
  assert.deepEqual(popularTier(HOT_COPIES - 1), { level: 1, label: 'Popular' })
  assert.deepEqual(popularTier(HOT_COPIES), { level: 2, label: 'Hot pick' })
  assert.equal(popularTier(undefined), null)
  assert.equal(popularTier('x'), null)
})
