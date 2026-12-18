import test from 'node:test'
import assert from 'node:assert/strict'
import { pickStartGroup } from './lastGroup.js'

const groups = [{ id: 'a', name: 'The Lads' }, { id: 'b', name: 'Work' }]

test('opens on the last group visited, if the person is still in it', () => {
  assert.equal(pickStartGroup(groups, 'b').id, 'b')
})

test('falls back to their first group when the remembered one is gone or unset', () => {
  assert.equal(pickStartGroup(groups, 'zzz').id, 'a')
  assert.equal(pickStartGroup(groups, null).id, 'a')
})

test('no groups means no start group (the app opens on Home)', () => {
  assert.equal(pickStartGroup([], 'a'), null)
  assert.equal(pickStartGroup(undefined, 'a'), null)
})
