import test from 'node:test'
import assert from 'node:assert/strict'
import { saveDraft, readDraft, clearDraft, hasDraftContent, describeDraft } from './slipDraft.js'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }
}
const form = { sport: 'football', event: 'Arsenal v Chelsea', market: 'Match Result', selection: 'Arsenal to win', oddsInput: '2.5', stake: '10', groupId: 'g1', extraLegs: [], hideStake: false, freeBet: false, bookmaker: 'Bet365', firstMeta: null, betLink: null }

test('a draft with something in it round-trips', () => {
  const s = fakeStorage()
  assert.equal(saveDraft('u1', form, 1000, s), true)
  const back = readDraft('u1', 2000, s)
  assert.equal(back.event, 'Arsenal v Chelsea')
  assert.equal(back.oddsInput, '2.5')
  assert.equal(back.groupId, 'g1')
})

test('an empty form is never saved, and each user has their own draft', () => {
  const s = fakeStorage()
  assert.equal(saveDraft('u1', { ...form, event: '', market: '', selection: '', oddsInput: '', stake: '' }, 1, s), false)
  assert.equal(s._m.size, 0)
  saveDraft('u1', form, 1, s)
  assert.equal(readDraft('u2', 2, s), null)
})

test('a draft older than a week is dropped', () => {
  const s = fakeStorage()
  saveDraft('u1', form, 0, s)
  assert.equal(readDraft('u1', 8 * 24 * 60 * 60 * 1000, s), null)
  assert.equal(s._m.size, 0)
})

test('clearing removes it, and broken storage never throws', () => {
  const s = fakeStorage()
  saveDraft('u1', form, 1, s)
  clearDraft('u1', s)
  assert.equal(readDraft('u1', 2, s), null)
  const broken = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
  assert.equal(saveDraft('u1', form, 1, broken), false)
  assert.equal(readDraft('u1', 1, broken), null)
  assert.doesNotThrow(() => clearDraft('u1', broken))
})

test('hasDraftContent and describeDraft', () => {
  assert.equal(hasDraftContent({ event: '  ' }), false)
  assert.equal(hasDraftContent({ stake: '5' }), true)
  assert.equal(describeDraft({ event: 'Arsenal v Chelsea' }), 'Arsenal v Chelsea')
  assert.equal(describeDraft({}), 'a slip')
})
