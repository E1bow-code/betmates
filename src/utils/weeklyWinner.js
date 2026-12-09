// "Winner of the week" for a group: whoever's up the most on settled bets over
// the past 7 days, via the SAME computeGroupLeaderboard the live Leaderboard
// uses (window 'week'), so this card can never disagree with the board below it.
//
// Two guards keep it from crowning nonsense:
//  - the winner has to actually be in profit - "winner: -£5.00" is a booby prize,
//    not a trophy, so a week where everyone lost gets no card;
//  - it needs at least two people settled in the window, otherwise "winner" is
//    just "the only one who bet".
import { computeGroupLeaderboard } from './groupLeaderboard.js'

export function weeklyWinner(posts, memberNames) {
  const rows = computeGroupLeaderboard(posts ?? [], memberNames ?? {}, 'week')
  if (rows.length < 2) return null
  const [winner, runnerUp] = rows
  if (!(winner.profit > 0)) return null
  return {
    userId: winner.userId,
    name: winner.name,
    profit: winner.profit,
    winRate: winner.winRate,
    roi: winner.roi,
    settledCount: winner.settledCount,
    runnerUp: { name: runnerUp.name, profit: runnerUp.profit }
  }
}
