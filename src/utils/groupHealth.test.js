import test from 'node:test'
import assert from 'node:assert/strict'
import { computeGroupHealth } from './groupHealth.js'

const DAY = 86400000
const NOW = Date.parse('2026-12-10T12:00:00Z')
const at = (daysAgo) => new Date(NOW - daysAgo * DAY).toISOString()
const members = (gid, n) => Array.from({ length: n }, (_, i) => ({ group_id: gid, user_id: `${gid}-u${i}` }))
const post = (gid, user, daysAgo) => ({ group_id: gid, user_id: `${gid}-u${user}`, created_at: at(daysAgo) })

test('a group is activated when 3+ members log within a week of creation', () => {
  const groups = [{ id: 'g1', created_at: at(10) }, { id: 'g2', created_at: at(10) }]
  const posts = [post('g1', 0, 9), post('g1', 1, 9), post('g1', 2, 8), post('g2', 0, 9), post('g2', 1, 9)]
  const h = computeGroupHealth(groups, [...members('g1', 4), ...members('g2', 4)], posts, NOW)
  assert.equal(h.totalGroups, 2)
  assert.equal(h.withThreeMembers, 2)
  assert.equal(h.activated, 1) // g2 only had two people log
})

test('activeNow needs 2+ different people logging in the last 7 days', () => {
  const groups = [{ id: 'g1', created_at: at(40) }]
  const posts = [post('g1', 0, 2), post('g1', 0, 3), post('g1', 1, 30)]
  assert.equal(computeGroupHealth(groups, members('g1', 3), posts, NOW).activeNow, 0) // one person logging twice isn't a group
  assert.equal(computeGroupHealth(groups, members('g1', 3), [...posts, post('g1', 2, 1)], NOW).activeNow, 1)
})

test('survival: of groups 4+ weeks old, those still logged by 2+ people 3+ weeks after creation', () => {
  const groups = [
    { id: 'old-alive', created_at: at(35) },
    { id: 'old-dead', created_at: at(35) },
    { id: 'young', created_at: at(10) }
  ]
  const posts = [
    post('old-alive', 0, 30), post('old-alive', 0, 5), post('old-alive', 1, 4), // two people, 30+ days after creation? created 35d ago; 5d ago = 30d after
    post('old-dead', 0, 34), post('old-dead', 1, 33), // only in the first days
    post('young', 0, 2), post('young', 1, 2)
  ]
  const h = computeGroupHealth(groups, [...members('old-alive', 3), ...members('old-dead', 3), ...members('young', 3)], posts, NOW)
  assert.equal(h.olderThanFourWeeks, 2)
  assert.equal(h.survived, 1)
})

test('computeGroupHealth tolerates empty input and ignores posts with no group', () => {
  assert.deepEqual(computeGroupHealth([], [], [], NOW), {
    totalGroups: 0, withThreeMembers: 0, activated: 0, activeNow: 0, olderThanFourWeeks: 0, survived: 0
  })
  assert.equal(computeGroupHealth([{ id: 'g', created_at: at(1) }], [], [{ group_id: null, user_id: 'x', created_at: at(0) }], NOW).activeNow, 0)
})
