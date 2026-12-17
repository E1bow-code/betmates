import test from 'node:test'
import assert from 'node:assert/strict'
import { shouldCheckForUpdate, UPDATE_CHECK_MIN_GAP_MS, watchForAppUpdate } from './swUpdate.js'

test('the update check runs first time, then waits out the gap', () => {
  assert.equal(shouldCheckForUpdate(NaN, 1000), true)
  assert.equal(shouldCheckForUpdate(1000, 1000 + UPDATE_CHECK_MIN_GAP_MS - 1), false)
  assert.equal(shouldCheckForUpdate(1000, 1000 + UPDATE_CHECK_MIN_GAP_MS), true)
})

test('watching is a harmless no-op where there are no service workers', () => {
  // Node has no navigator.serviceWorker: it must not throw, and must hand back a stop function.
  const stop = watchForAppUpdate({ onUpdate() { throw new Error('should not fire') } })
  assert.equal(typeof stop, 'function')
  stop()
})
