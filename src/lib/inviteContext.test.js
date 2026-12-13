import test from 'node:test'
import assert from 'node:assert/strict'
import { readInviteFromPage, inviteMatchesPending } from './inviteContext.js'

const docWith = (content) => ({ querySelector: () => (content == null ? null : { getAttribute: () => content }) })

test('readInviteFromPage reads the edge-function tag and ignores anything else', () => {
  assert.deepEqual(readInviteFromPage(docWith(JSON.stringify({ code: 'ABC123', name: 'Sunday League', memberCount: 5 }))), {
    code: 'ABC123',
    name: 'Sunday League',
    memberCount: 5,
    avatarUrl: null
  })
  assert.equal(readInviteFromPage(docWith(null)), null)
  assert.equal(readInviteFromPage(docWith('garbage')), null)
})

test('inviteMatchesPending only trusts the invite for the code that was stashed', () => {
  const invite = { code: 'ABC123', name: 'x', memberCount: 1 }
  assert.equal(inviteMatchesPending(invite, 'abc123'), true)
  assert.equal(inviteMatchesPending(invite, 'ZZZ999'), false)
  assert.equal(inviteMatchesPending(invite, null), false)
  assert.equal(inviteMatchesPending(null, 'ABC123'), false)
})
