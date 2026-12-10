import test from 'node:test'
import assert from 'node:assert/strict'
import { earliestKickoff, loggedBeforeKickoff } from './betTiming.js'

const at = (min) => new Date(Date.now() + min * 60000).toISOString()

test('loggedBeforeKickoff is true only when created before a known kick-off', () => {
  assert.equal(loggedBeforeKickoff({ createdAt: at(-30), selections: [{ kickoff: at(60) }] }), true)
  assert.equal(loggedBeforeKickoff({ createdAt: at(-30), selections: [{ kickoff: at(-90) }] }), false)
})

test('loggedBeforeKickoff is false when there is no kick-off time (typed / scanned bets)', () => {
  assert.equal(loggedBeforeKickoff({ createdAt: at(-30), selections: [{ event: 'A v B' }] }), false)
  assert.equal(loggedBeforeKickoff({ createdAt: at(-30), selections: [] }), false)
  assert.equal(loggedBeforeKickoff({}), false)
  assert.equal(loggedBeforeKickoff(undefined), false)
})

test('earliestKickoff uses the earliest leg and ignores malformed times', () => {
  const a = at(30)
  const b = at(10)
  assert.equal(earliestKickoff([{ kickoff: a }, { kickoff: b }, { kickoff: 'nonsense' }]), new Date(b).getTime())
  assert.equal(earliestKickoff([{ kickoff: 'nonsense' }]), null)
})
