import test from 'node:test'
import assert from 'node:assert/strict'
import { isPaused, withPause } from './notificationPause.js'

const NOW = Date.parse('2026-12-10T12:00:00Z')

test('withPause sets a future pausedUntil for 24h / 7d and leaves other prefs alone', () => {
  const day = withPause({ betSettled: true }, '24h', NOW)
  assert.equal(day.pausedUntil, '2026-12-11T12:00:00.000Z')
  assert.equal(day.betSettled, true)
  assert.equal(withPause({}, '7d', NOW).pausedUntil, '2026-12-17T12:00:00.000Z')
})

test('withPause(null) resumes by removing the pause', () => {
  const resumed = withPause({ betSettled: true, pausedUntil: '2026-12-11T12:00:00.000Z' }, null, NOW)
  assert.equal('pausedUntil' in resumed, false)
  assert.equal(resumed.betSettled, true)
})

test('isPaused is true only while pausedUntil is in the future', () => {
  assert.equal(isPaused({ pausedUntil: '2026-12-11T12:00:00.000Z' }, NOW), true)
  assert.equal(isPaused({ pausedUntil: '2026-12-10T11:59:59.000Z' }, NOW), false)
  assert.equal(isPaused({}, NOW), false)
  assert.equal(isPaused(undefined, NOW), false)
  assert.equal(isPaused({ pausedUntil: 'garbage' }, NOW), false)
})
