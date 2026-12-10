import test from 'node:test'
import assert from 'node:assert/strict'
import { pushPromptMode, defaultPrefsOnEnable, PUSH_PROMPT_COOLDOWN_MS } from './pushPrompt.js'

const base = { supported: true, ios: false, standalone: false, permission: 'default', hasActivity: true, demo: false }

test('asks only once the person has done something', () => {
  assert.equal(pushPromptMode(base), 'enable')
  assert.equal(pushPromptMode({ ...base, hasActivity: false }), null)
  assert.equal(pushPromptMode({ ...base, demo: true }), null)
})

test('never asks again after yes or no, and respects "Not now" for two weeks', () => {
  assert.equal(pushPromptMode({ ...base, permission: 'granted' }), null)
  assert.equal(pushPromptMode({ ...base, permission: 'denied' }), null)
  const now = 1_000_000_000_000
  assert.equal(pushPromptMode({ ...base, dismissedAt: now - 1000, now }), null)
  assert.equal(pushPromptMode({ ...base, dismissedAt: now - PUSH_PROMPT_COOLDOWN_MS - 1, now }), 'enable')
})

test('iPhone in a browser tab is pointed at installing first; elsewhere unsupported is silent', () => {
  assert.equal(pushPromptMode({ ...base, supported: false, ios: true, standalone: false }), 'install')
  assert.equal(pushPromptMode({ ...base, supported: false, ios: true, standalone: true }), null)
  assert.equal(pushPromptMode({ ...base, supported: false, ios: false }), null)
})

test('defaultPrefsOnEnable switches on settled + weekly recap but never overrides a choice', () => {
  assert.deepEqual(defaultPrefsOnEnable({}), { prefs: { betSettled: true, weeklyRecap: true }, changed: true })
  assert.deepEqual(defaultPrefsOnEnable(undefined).prefs, { betSettled: true, weeklyRecap: true })
  const chosen = defaultPrefsOnEnable({ betSettled: false, weeklyRecap: false, betPosted: true })
  assert.equal(chosen.changed, false)
  assert.deepEqual(chosen.prefs, { betSettled: false, weeklyRecap: false, betPosted: true })
})
