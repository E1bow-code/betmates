import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { sportsDbFetch, sportsDbKeys, resetSportsDbKeyMemory } from '../../netlify/functions/_sportsDb.js'

beforeEach(() => resetSportsDbKeyMemory())

// A fake fetch that answers per key.
const fakeFetch = (byKey, calls = []) => async (url) => {
  const key = url.split('/json/')[1].split('/')[0]
  calls.push(key)
  const status = byKey[key] ?? 500
  return { status, ok: status >= 200 && status < 300 }
}

test('key order: the owner key first, then the public free key, then the legacy one, no duplicates', () => {
  assert.deepEqual(sportsDbKeys('mykey'), ['mykey', '123', '3'])
  assert.deepEqual(sportsDbKeys(undefined), ['123', '3'])
  assert.deepEqual(sportsDbKeys('123'), ['123', '3'])
})

test('a refused key falls through to the next, and the working one is remembered', async () => {
  const calls = []
  const f = fakeFetch({ 123: 200, 3: 403 }, calls)
  const res = await sportsDbFetch('searchteams.php?t=Arsenal', f, undefined)
  assert.equal(res.ok, true)
  assert.deepEqual(calls, ['123'])
  const calls2 = []
  await sportsDbFetch('x', fakeFetch({ 123: 200 }, calls2), undefined)
  assert.deepEqual(calls2, ['123']) // straight to the remembered key
})

test('403 on the owner key and the free key, 200 on the legacy one', async () => {
  const calls = []
  const res = await sportsDbFetch('p', fakeFetch({ mine: 403, 123: 403, 3: 200 }, calls), 'mine')
  assert.equal(res.ok, true)
  assert.deepEqual(calls, ['mine', '123', '3'])
})

test('every key refused: the last refusal comes back so the caller can report it', async () => {
  const res = await sportsDbFetch('p', fakeFetch({ 123: 403, 3: 403 }), undefined)
  assert.equal(res.status, 403)
})

test('other statuses are not key problems: a 429 or 500 returns at once without trying more keys', async () => {
  const calls = []
  const res = await sportsDbFetch('p', fakeFetch({ 123: 429 }, calls), undefined)
  assert.equal(res.status, 429)
  assert.deepEqual(calls, ['123'])
})
