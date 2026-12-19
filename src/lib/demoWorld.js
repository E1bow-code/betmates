// @ts-check
// The "Try it without an account" sample world: one group, five mates, a
// spread of settled bets. LandingPreview, seedDemoWorld, and the tests all
// read from here so the example board, the demo leaderboard, Explore, and
// the weekly recap cannot drift into three different sets of numbers.
import { computeStats } from '../utils/trackerStats.js'

/** @typedef {'football'|'ufc'|'boxing'|'racing'} DemoSport */
/** @typedef {'won'|'lost'|'open'} DemoStatus */
/** @typedef {[string, DemoSport, string, string, number, number, DemoStatus, number]} DemoBet */

export const DEMO_EMAIL_DOMAIN = 'demo.slipmates.co.uk'

export const DEMO_USERS = [
  { id: 'demo-you', displayName: 'Alex', friendCode: 'DEMOYO' },
  { id: 'demo-jess', displayName: 'Jess', friendCode: 'DEMOJE' },
  { id: 'demo-danny', displayName: 'Danny', friendCode: 'DEMODA' },
  { id: 'demo-priya', displayName: 'Priya', friendCode: 'DEMOPR' },
  { id: 'demo-marcus', displayName: 'Marcus', friendCode: 'DEMOMA' }
]

// [userId, sport, event, selection, odds, stake, status, daysAgo]
// daysAgo is kept inside 6 so every settled bet falls in the Week window
// AND the last-seven-days recap - otherwise the recap and the all-time
// board tell two different P&L stories for the same sample group.
/** @type {DemoBet[]} */
export const DEMO_BETS = [
  ['demo-jess', 'football', 'Arsenal v Chelsea', 'Arsenal to win', 2.1, 20, 'won', 1],
  ['demo-jess', 'football', 'Man City v Everton', 'Man City to win', 1.5, 30, 'won', 3],
  ['demo-jess', 'ufc', 'Jones v Aspinall', 'Aspinall to win', 2.4, 10, 'lost', 4],
  ['demo-jess', 'boxing', 'Usyk v Fury', 'Usyk to win', 1.8, 25, 'won', 6],
  ['demo-danny', 'ufc', 'Pereira v Hill', 'Pereira by KO', 2.6, 15, 'won', 2],
  ['demo-danny', 'ufc', 'Topuria v Volkanovski', 'Topuria to win', 1.7, 20, 'won', 5],
  ['demo-danny', 'football', 'Spurs v Newcastle', 'Both teams to score', 1.8, 20, 'lost', 3],
  ['demo-danny', 'racing', 'Ascot 3:15', 'Golden Mile', 4.5, 10, 'lost', 6],
  ['demo-priya', 'football', 'Liverpool v United', 'Liverpool to win', 1.65, 25, 'won', 2],
  ['demo-priya', 'football', 'Villa v West Ham', 'Over 2.5 goals', 1.9, 20, 'won', 4],
  ['demo-priya', 'boxing', 'Joshua v Dubois', 'Dubois to win', 2.9, 10, 'lost', 5],
  ['demo-marcus', 'football', 'Brighton v Fulham', 'Draw', 3.4, 15, 'lost', 2],
  ['demo-marcus', 'racing', 'Cheltenham 2:40', 'Constitution Hill', 1.4, 40, 'won', 6],
  ['demo-marcus', 'ufc', 'Makhachev v Tsarukyan', 'Makhachev to win', 1.5, 30, 'lost', 4],
  ['demo-you', 'football', 'Leeds v Sunderland', 'Leeds to win', 2.2, 15, 'won', 1],
  ['demo-you', 'boxing', 'Canelo v Crawford', 'Crawford to win', 2.0, 20, 'lost', 5],
  ['demo-you', 'football', 'Chelsea v Spurs', 'Chelsea to win', 2.0, 10, 'open', 0]
]

// Market names follow the same labels the live pickers and OCR already use
// (Fight winner / Method of victory for combat sports, Match result for 1X2).
/** @param {string} sport @param {string} selection */
export function demoMarketLabel(sport, selection) {
  if (sport === 'ufc' || sport === 'boxing') {
    return /\bby\b/i.test(selection) ? 'Method of victory' : 'Fight winner'
  }
  if (sport === 'racing') return 'Win'
  if (/both teams to score/i.test(selection)) return 'Both Teams to Score'
  if (/\b(over|under)\b/i.test(selection)) return 'Total Goals'
  return 'Match result'
}

/** @param {number} stake @param {number} odds @param {string} status */
export function demoPotentialReturn(stake, odds, status) {
  if (status === 'lost') return 0
  return Math.round(stake * odds * 100) / 100
}

export function demoBetPosts(now = Date.now()) {
  const day = 86400000
  return DEMO_BETS.map(([userId, sport, event, selection, odds, stake, status, daysAgo], i) => {
    const settled = status !== 'open'
    return {
      id: `demo-bet-${i}`,
      groupId: 'demo-group',
      userId,
      sport,
      marketType: 'single',
      selections: [{ event, market: demoMarketLabel(sport, selection), selection, odds, bookmaker: 'Bet365' }],
      stake,
      stakeHidden: false,
      potentialReturn: demoPotentialReturn(stake, odds, status),
      status,
      createdAt: new Date(now - (daysAgo + 0.4) * day).toISOString(),
      settledAt: settled ? new Date(now - daysAgo * day).toISOString() : null,
      outcomes: null,
      visibility: 'public',
      caption: null,
      photoUrl: null,
      videoUrl: null,
      tag: null,
      autoHidden: false
    }
  })
}

export function demoLeaderboardRows(now = Date.now()) {
  const posts = demoBetPosts(now)
  const names = Object.fromEntries(DEMO_USERS.map((u) => [u.id, u.displayName]))
  const byUser = new Map()
  for (const post of posts) {
    if (!byUser.has(post.userId)) byUser.set(post.userId, [])
    byUser.get(post.userId).push(post)
  }
  return [...byUser.entries()]
    .map(([userId, userPosts]) => ({ userId, name: names[userId], ...computeStats(userPosts) }))
    .filter((row) => row.decidedCount > 0)
    .sort((a, b) => b.profit - a.profit)
    .map((row, i) => ({ ...row, rank: i + 1 }))
}

export function demoGroupProfit(now = Date.now()) {
  return demoLeaderboardRows(now).reduce((sum, row) => sum + row.profit, 0)
}
