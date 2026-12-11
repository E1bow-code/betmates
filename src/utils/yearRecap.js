import { SPORT_LABEL } from '../lib/sportsConfig.js'
import { atRisk, betProfit } from './betMoney.js'
import { computeLongestWinStreak } from './trackerStats.js'

// "Your year in bets" - the numbers behind the shareable card. Everything is the user's OWN entries
// (private tracker bets and ones posted to groups alike), and goes through betMoney so free bets and
// void legs are treated the way the Tracker treats them.

export const MIN_SETTLED_FOR_RECAP = 3

// Which year's recap to offer, and when. December shows this year's; January shows last year's (people
// share it after midnight). Any other month: none - it isn't a recap yet, and a permanent card is clutter.
export function recapYear(now = new Date()) {
  const m = now.getMonth()
  if (m === 11) return now.getFullYear()
  if (m === 0) return now.getFullYear() - 1
  return null
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function combinedOdds(bet) {
  const legs = bet.selections ?? []
  const product = legs.reduce((acc, s) => acc * (Number(s.odds) || 1), 1)
  return Number.isFinite(product) ? product : null
}

// -> null when there isn't enough to say anything honest yet, else the recap.
export function computeYearRecap(entries, year) {
  const settled = (entries ?? []).filter(
    (e) => ['won', 'lost', 'void'].includes(e.status) && e.settledAt && new Date(e.settledAt).getFullYear() === year
  )
  const decided = settled.filter((e) => e.status === 'won' || e.status === 'lost')
  if (decided.length < MIN_SETTLED_FOR_RECAP) return null

  const staked = settled.reduce((sum, e) => sum + atRisk(e), 0)
  const profit = settled.reduce((sum, e) => sum + (e.stake ? betProfit(e) : 0), 0)
  const wins = decided.filter((e) => e.status === 'won')

  let bestWin = null
  let longestOdds = null
  for (const e of wins) {
    if (e.stake) {
      const p = betProfit(e)
      if (!bestWin || p > bestWin.profit) bestWin = { profit: p, event: e.selections?.[0]?.event ?? 'Bet' }
    }
    const odds = combinedOdds(e)
    if (odds && odds > 1 && (!longestOdds || odds > longestOdds.odds)) longestOdds = { odds, event: e.selections?.[0]?.event ?? 'Bet' }
  }

  const byMonth = new Map()
  for (const e of settled) {
    if (!e.stake) continue
    const m = new Date(e.settledAt).getMonth()
    byMonth.set(m, (byMonth.get(m) ?? 0) + betProfit(e))
  }
  let bestMonth = null
  for (const [m, p] of byMonth) if (p > 0 && (!bestMonth || p > bestMonth.profit)) bestMonth = { month: MONTHS[m], profit: p }

  const sportCounts = new Map()
  for (const e of entries) {
    if (!e.createdAt || new Date(e.createdAt).getFullYear() !== year || !e.sport) continue
    sportCounts.set(e.sport, (sportCounts.get(e.sport) ?? 0) + 1)
  }
  const topSport = [...sportCounts.entries()].sort((a, b) => b[1] - a[1])[0]

  return {
    year,
    betsLogged: (entries ?? []).filter((e) => e.createdAt && new Date(e.createdAt).getFullYear() === year).length,
    settledCount: decided.length,
    winRate: Math.round((wins.length / decided.length) * 100),
    staked,
    profit,
    roi: staked > 0 ? Math.round((profit / staked) * 1000) / 10 : null,
    longestStreak: computeLongestWinStreak(settled),
    bestWin,
    longestOdds,
    bestMonth,
    favouriteSport: topSport ? (SPORT_LABEL[topSport[0]] ?? topSport[0]) : null
  }
}
