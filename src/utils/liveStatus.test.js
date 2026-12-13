import test from 'node:test'
import assert from 'node:assert/strict'
import { isLive, hasFinished, dropFinished } from './liveStatus.js'

test('isLive is true between kickoff and kickoff+duration', () => {
  const kickoff = new Date(Date.now() - 30 * 60000).toISOString()
  assert.equal(isLive(kickoff, 'football'), true)
})

test('isLive is false before kickoff and false once the duration has elapsed', () => {
  assert.equal(isLive(new Date(Date.now() + 60000).toISOString(), 'football'), false)
  assert.equal(isLive(new Date(Date.now() - 200 * 60000).toISOString(), 'football'), false)
})

test('hasFinished is the complement of isLive past kickoff', () => {
  const stillOn = new Date(Date.now() - 30 * 60000).toISOString()
  const wayOver = new Date(Date.now() - 200 * 60000).toISOString()
  assert.equal(hasFinished(stillOn, 'football'), false)
  assert.equal(hasFinished(wayOver, 'football'), true)
})

test('isLive and hasFinished both handle missing kickoff gracefully', () => {
  assert.equal(isLive(null, 'racing'), false)
  assert.equal(hasFinished(null, 'racing'), false)
})

const ago = (min) => new Date(Date.now() - min * 60000).toISOString()
const ahead = (min) => new Date(Date.now() + min * 60000).toISOString()

test('dropFinished removes a football game that kicked off hours ago but keeps live and upcoming ones', () => {
  const items = [{ id: 'done', kickoff: ago(6 * 60) }, { id: 'live', kickoff: ago(40) }, { id: 'soon', kickoff: ahead(90) }]
  assert.deepEqual(dropFinished(items, 'football').map((i) => i.id), ['live', 'soon'])
})

test('dropFinished uses offTime for racing and keeps items with no start time', () => {
  const items = [{ id: 'old-race', offTime: ago(60) }, { id: 'next-race', offTime: ahead(20) }, { id: 'undated' }]
  assert.deepEqual(dropFinished(items, 'racing').map((i) => i.id), ['next-race', 'undated'])
})

test('a UFC card still inside its window outlasts a football match', () => {
  assert.equal(hasFinished(ago(180), 'football'), true)
  assert.equal(hasFinished(ago(180), 'ufc'), false)
})

test('dropFinished passes non-arrays through untouched', () => {
  assert.equal(dropFinished(null, 'football'), null)
})
