import test from 'node:test'
import assert from 'node:assert/strict'
import { buildLocalProfile } from './localPublicProfile.js'

const post = (over) => ({ stake: 10, stakeHidden: false, status: 'won', potentialReturn: 25, sport: 'football', createdAt: '2026-12-10T12:00:00Z', settledAt: '2026-12-10T20:00:00Z', selections: [{ event: 'Arsenal v Chelsea', market: 'Match result', selection: 'Arsenal', odds: 2.5 }], ...over })

test('builds the profile page shape from local posts', () => {
  const p = buildLocalProfile({ id: 'u1', displayName: 'Jess' }, [post({}), post({ status: 'lost', potentialReturn: 0, createdAt: '2026-12-11T12:00:00Z' })])
  assert.equal(p.id, 'u1')
  assert.equal(p.displayName, 'Jess')
  assert.equal(p.avatarUrl, null)
  assert.ok(p.stats && typeof p.stats.winRate === 'number')
  assert.equal(p.recent.length, 2)
  assert.equal(p.recent[0].status, 'lost') // newest first
  assert.equal(p.memberSince, '2026-12-10T12:00:00Z')
  assert.deepEqual(p.titles, [])
})

test('a person with no bets still gets a loadable profile', () => {
  const p = buildLocalProfile({ id: 'u2', displayName: 'Sam' }, [])
  assert.ok(p.stats)
  assert.deepEqual(p.recent, [])
})

test('hidden stakes never feed the numbers or the recent list', () => {
  const p = buildLocalProfile({ id: 'u3', displayName: 'Dan' }, [post({ stakeHidden: true })])
  assert.deepEqual(p.recent, [])
})
