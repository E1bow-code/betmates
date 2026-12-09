import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMatesActivity } from './matesActivity.js'

const group = { id: 'g1', name: 'Sunday League' }
const post = (id, userId, minsAgo, extra = {}) => ({
  id,
  userId,
  status: 'open',
  createdAt: new Date(Date.now() - minsAgo * 60000).toISOString(),
  selections: [{ event: 'Arsenal v Chelsea', selection: 'Arsenal to win', odds: 2 }],
  stake: 10,
  ...extra
})

test('buildMatesActivity merges groups newest-first and names you as You', () => {
  const rows = buildMatesActivity(
    [
      { group, posts: [post('a', 'u1', 30), post('b', 'me', 5)], names: { u1: 'Alex', me: 'Sam' } },
      { group: { id: 'g2', name: 'Work' }, posts: [post('c', 'u2', 10)], names: { u2: 'Dee' } }
    ],
    'me'
  )
  assert.deepEqual(rows.map((r) => r.id), ['b', 'c', 'a'])
  assert.equal(rows[0].name, 'You')
  assert.equal(rows[1].groupName, 'Work')
  assert.equal(rows[2].name, 'Alex')
})

test('buildMatesActivity never exposes the stake', () => {
  const [row] = buildMatesActivity([{ group, posts: [post('a', 'u1', 1)], names: { u1: 'Alex' } }], 'me')
  assert.equal('stake' in row, false)
})

test('buildMatesActivity prices a total-odds multi at its combined odds and counts extra legs', () => {
  const multi = post('m', 'u1', 1, {
    selections: [
      { event: 'A v B', selection: 'A', odds: 6.5, totalOnly: true },
      { event: 'C v D', selection: 'C', odds: 1, totalOnly: true }
    ]
  })
  const [row] = buildMatesActivity([{ group, posts: [multi], names: {} }], 'me')
  assert.equal(row.odds, 6.5)
  assert.equal(row.extraLegs, 1)
  assert.equal(row.name, 'Someone')
})

test('buildMatesActivity respects the limit and tolerates empty input', () => {
  const many = Array.from({ length: 10 }, (_, i) => post(`p${i}`, 'u1', i + 1))
  assert.equal(buildMatesActivity([{ group, posts: many, names: {} }], 'me', 4).length, 4)
  assert.deepEqual(buildMatesActivity(undefined, 'me'), [])
  assert.deepEqual(buildMatesActivity([{ group, posts: [{ id: 'x', userId: 'u', selections: [] }], names: {} }], 'me'), [])
})

test('buildMatesActivity multiplies the legs of an ordinary multi too', () => {
  const multi = post('m2', 'u1', 1, {
    selections: [
      { event: 'A v B', selection: 'A', odds: 2 },
      { event: 'C v D', selection: 'C', odds: 3 },
      { event: 'E v F', selection: 'E', odds: 1.5 }
    ]
  })
  const [row] = buildMatesActivity([{ group, posts: [multi], names: {} }], 'me')
  assert.equal(row.odds, 9)
})
