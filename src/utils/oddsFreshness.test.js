import test from 'node:test'
import assert from 'node:assert/strict'
import { oddsFreshnessNote } from './oddsFreshness.js'

const NOW = Date.parse('2026-12-19T15:00:00Z')
const ago = (h) => new Date(NOW - h * 3_600_000).toISOString()

test('fresh prices just say when they were fetched', () => {
  assert.match(oddsFreshnessNote({ source: 'db', updatedAt: ago(1) }, NOW), /^Odds updated \d\d:\d\d$/)
})
test('older prices warn that they may have moved, and a day-old list names the day', () => {
  assert.match(oddsFreshnessNote({ source: 'db', updatedAt: ago(8) }, NOW), /may have moved/)
  assert.match(oddsFreshnessNote({ source: 'db-stale', updatedAt: ago(40) }, NOW), /^Odds last updated \w{3},? \d+ \w{3},? \d\d:\d\d - they may have moved\.$/)
})
test('ESPN and sample data are described honestly; no timestamp, no claim', () => {
  assert.match(oddsFreshnessNote({ source: 'espn' }, NOW), /DraftKings, via ESPN/)
  assert.match(oddsFreshnessNote({ source: 'mock' }, NOW), /Sample prices/)
  assert.equal(oddsFreshnessNote({ source: 'live-cached', updatedAt: null }, NOW), null)
  assert.equal(oddsFreshnessNote({ source: 'db', updatedAt: 'garbage' }, NOW), null)
  assert.equal(oddsFreshnessNote(null, NOW), null)
})
