import test from 'node:test'
import assert from 'node:assert/strict'
import { memberActivity, activityLabel, quietMembers, nudgeText } from './memberActivity.js'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const day = 86400000
const members = [
  { id: 'a', displayName: 'Alex' },
  { id: 'b', displayName: 'Ben' },
  { id: 'c', displayName: 'Cal' },
  { id: 'd', displayName: 'Dee' }
]
const post = (userId, daysAgo) => ({ userId, createdAt: new Date(NOW - daysAgo * day).toISOString() })

test('memberActivity counts bets logged in the last 7 days and remembers the latest', () => {
  const rows = memberActivity([post('a', 1), post('a', 3), post('b', 12), post('ghost', 1)], members, NOW)
  const by = Object.fromEntries(rows.map((r) => [r.id, r]))
  assert.equal(by.a.betsThisWeek, 2)
  assert.equal(by.b.betsThisWeek, 0)
  assert.equal(by.c.lastBetAt, null)
  assert.equal(rows.length, 4) // people who left / unknown users are ignored
})

test('activityLabel reads naturally', () => {
  const rows = Object.fromEntries(memberActivity([post('a', 1), post('b', 12)], members, NOW).map((r) => [r.id, r]))
  assert.equal(activityLabel(rows.a, NOW), '1 bet this week')
  assert.equal(activityLabel(rows.b, NOW), 'last bet 12d ago')
  assert.equal(activityLabel(rows.c, NOW), 'no bets yet')
})

test('quietMembers excludes the sender, and nudgeText names who is quiet', () => {
  const rows = memberActivity([post('a', 1)], members, NOW)
  const quiet = quietMembers(rows, 'b')
  assert.deepEqual(quiet.map((r) => r.name), ['Cal', 'Dee'])
  const text = nudgeText('Sunday League', quiet, 'https://slipmates.co.uk/join/ABC')
  assert.match(text, /^Sunday League: Cal, Dee - nothing logged this week yet\./)
  assert.match(text, /https:\/\/slipmates\.co\.uk\/join\/ABC$/)
  assert.match(nudgeText('G', ['1', '2', '3', '4', '5'].map((n) => ({ name: n })), 'u'), /1, 2, 3 and 2 more/)
})
