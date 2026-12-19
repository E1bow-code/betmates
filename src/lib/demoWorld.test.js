import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeGroupRecap } from '../utils/groupRecap.js'
import {
  DEMO_BETS,
  DEMO_EMAIL_DOMAIN,
  DEMO_USERS,
  demoBetPosts,
  demoGroupProfit,
  demoLeaderboardRows,
  demoMarketLabel
} from './demoWorld.js'

test('demo emails use the Slipmates domain', () => {
  assert.equal(DEMO_EMAIL_DOMAIN, 'demo.slipmates.co.uk')
  assert.ok(DEMO_USERS.every((u) => u.id.startsWith('demo-')))
})

test('combat-sports demo bets use fight market labels, not Match result', () => {
  assert.equal(demoMarketLabel('ufc', 'Aspinall to win'), 'Fight winner')
  assert.equal(demoMarketLabel('ufc', 'Pereira by KO'), 'Method of victory')
  assert.equal(demoMarketLabel('boxing', 'Usyk to win'), 'Fight winner')
  assert.equal(demoMarketLabel('boxing', 'Crawford to win'), 'Fight winner')
  const posts = demoBetPosts()
  for (const post of posts.filter((p) => p.sport === 'ufc' || p.sport === 'boxing')) {
    assert.notEqual(post.selections[0].market, 'Match result')
  }
})

test('demo leaderboard, landing sample, and weekly recap share one set of figures', () => {
  const now = Date.now()
  const rows = demoLeaderboardRows(now)
  const jess = rows.find((r) => r.userId === 'demo-jess')
  assert.equal(jess.profit, 47)
  assert.equal(jess.winRate, 75)
  assert.equal(rows[0].name, 'Jess')
  assert.equal(demoGroupProfit(now), 48.25)

  const names = Object.fromEntries(DEMO_USERS.map((u) => [u.id, u.displayName]))
  const recap = computeGroupRecap(demoBetPosts(now), names, now)
  assert.equal(recap.groupProfit, 48.25)
  assert.equal(recap.settledCount, DEMO_BETS.filter((b) => b[6] !== 'open').length)
  assert.equal(recap.topTipster.name, 'Jess')
  assert.equal(recap.topTipster.profit, 47)
})

test('every demo bet is public so Explore all-time matches the group board', () => {
  assert.ok(demoBetPosts().every((p) => p.visibility === 'public'))
})
