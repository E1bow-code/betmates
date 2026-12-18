import test from 'node:test'
import assert from 'node:assert/strict'
import { shareOrCopy } from './share.js'

// node has a read-only global `navigator`, so swap it with defineProperty for each case.
function withEnv({ navigatorObj, windowObj }, fn) {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const win = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'navigator', { value: navigatorObj, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'window', { value: windowObj, configurable: true, writable: true })
  return fn().finally(() => {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav)
    else delete globalThis.navigator
    if (win) Object.defineProperty(globalThis, 'window', win)
    else delete globalThis.window
  })
}

const args = { title: 'Join', text: 'Join my group', url: 'https://slipmates.co.uk/join/ABC123' }

test('uses the share sheet when there is one', async () => {
  let shared = null
  await withEnv({ navigatorObj: { share: async (x) => { shared = x } }, windowObj: {} }, async () => {
    assert.equal(await shareOrCopy(args), 'shared')
  })
  assert.equal(shared.url, args.url)
})

test('copies when there is no share sheet', async () => {
  let copied = null
  await withEnv({ navigatorObj: { clipboard: { writeText: async (t) => { copied = t } } }, windowObj: {} }, async () => {
    assert.equal(await shareOrCopy(args), 'copied')
  })
  assert.match(copied, /ABC123/)
})

test('when copying is blocked it shows the link instead of throwing the browser error', async () => {
  let prompted = null
  const denied = { clipboard: { writeText: async () => { throw new Error("Failed to execute 'writeText' on 'Clipboard': Write permission denied.") } } }
  await withEnv({ navigatorObj: denied, windowObj: { prompt: (msg, value) => { prompted = value } } }, async () => {
    assert.equal(await shareOrCopy(args), 'shown')
  })
  assert.match(prompted, /ABC123/)
})

test('a cancelled share sheet is not an error', async () => {
  const abort = Object.assign(new Error('x'), { name: 'AbortError' })
  await withEnv({ navigatorObj: { share: async () => { throw abort } }, windowObj: {} }, async () => {
    assert.equal(await shareOrCopy(args), 'cancelled')
  })
})
