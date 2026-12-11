import {
  computeStats,
  computeBestWeek,
  computePerfectWeek,
  computeLongestWinStreak
} from './trackerStats.js'

// Highest single-bet combined odds among wins, for the "underdog" badge -
// a multi-leg bet's combined price, not any one leg's.
function highestWinOdds(entries) {
  const wins = entries.filter((e) => e.stake && e.status === 'won')
  if (!wins.length) return 0
  return Math.max(...wins.map((e) => (e.selections ?? []).reduce((acc, s) => acc * s.odds, 1)))
}

function distinctSportsCount(entries) {
  const settled = entries.filter((e) => e.stake && ['won', 'lost', 'void'].includes(e.status))
  return new Set(settled.map((e) => e.sport ?? 'football')).size
}

function highestStake(entries) {
  const staked = entries.filter((e) => e.stake).map((e) => Number(e.stake))
  return staked.length ? Math.max(...staked) : 0
}

// Rarity is how hard a badge is to get, shown as a tier on the badge: common -> uncommon -> rare -> legendary.
export const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 }
export const RARITY_LABEL = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', legendary: 'Legendary' }
const FIGHT_SPORTS = new Set(['ufc', 'boxing'])

// The most legs on any WON bet, and the most on a won bet whose every leg is a fight (UFC / boxing) - a fight
// night accumulator. A bet's legs are its selections (a total-price multi stores one selection per leg). No stake
// is needed: a free pick'em acca landing counts the same.
function biggestWonAccas(entries) {
  let any = 0
  let fights = 0
  for (const e of entries) {
    if (e.status !== 'won') continue
    const legs = e.selections?.length ?? 0
    any = Math.max(any, legs)
    if (FIGHT_SPORTS.has(e.sport)) fights = Math.max(fights, legs)
  }
  return { any, fights }
}

// The full catalog, earned or not - each entry is self-contained (icon,
// label, how to unlock it, and the check itself) so the achievements page
// can render locked ones with their own hint text instead of just omitting
// them. Order is roughly easiest-to-hardest within each theme.
export function computeAchievements(entries) {
  const stats = computeStats(entries)
  const longestStreak = computeLongestWinStreak(entries)
  const bestWeek = computeBestWeek(entries)
  const perfectWeek = computePerfectWeek(entries)
  const wins = entries.filter((e) => e.stake && e.status === 'won').length
  const sportsCount = distinctSportsCount(entries)
  const topOdds = highestWinOdds(entries)
  const maxStake = highestStake(entries)
  const accas = biggestWonAccas(entries)

  return [
    { id: 'first-win', rarity: 'common', icon: 'target', label: 'First win', hint: 'Win your first bet.', earned: wins >= 1 },
    { id: 'logged-10', rarity: 'common', icon: 'book', label: '10 bets logged', hint: 'Log 10 bets, win or lose.', earned: entries.length >= 10 },
    { id: 'logged-50', rarity: 'uncommon', icon: 'book', label: '50 bets logged', hint: 'Log 50 bets.', earned: entries.length >= 50 },
    { id: 'logged-100', rarity: 'rare', icon: 'book', label: '100 bets logged', hint: 'Log 100 bets.', earned: entries.length >= 100 },
    { id: 'profit-50', rarity: 'common', icon: 'money', label: '£50 lifetime profit', hint: 'Reach £50 total profit.', earned: stats.profit >= 50 },
    { id: 'profit-100', rarity: 'uncommon', icon: 'money', label: '£100 lifetime profit', hint: 'Reach £100 total profit.', earned: stats.profit >= 100 },
    { id: 'profit-250', rarity: 'rare', icon: 'money', label: '£250 lifetime profit', hint: 'Reach £250 total profit.', earned: stats.profit >= 250 },
    { id: 'profit-500', rarity: 'legendary', icon: 'money', label: '£500 lifetime profit', hint: 'Reach £500 total profit.', earned: stats.profit >= 500 },
    { id: 'streak-3', rarity: 'common', icon: 'flame', label: '3-win streak', hint: 'Win 3 bets in a row.', earned: longestStreak >= 3 },
    { id: 'streak-5', rarity: 'uncommon', icon: 'flame', label: '5-win streak', hint: 'Win 5 bets in a row.', earned: longestStreak >= 5 },
    { id: 'streak-10', rarity: 'rare', icon: 'flame', label: '10-win streak', hint: 'Win 10 bets in a row.', earned: longestStreak >= 10 },
    {
      id: 'perfect-week',
      rarity: 'uncommon',
      icon: 'perfect',
      label: 'Perfect week',
      hint: 'Win every bet you settle in a week (2 bets minimum).',
      earned: !!perfectWeek
    },
    { id: 'winning-week', rarity: 'common', icon: 'trophy', label: 'Winning week', hint: 'Finish any week in profit.', earned: !!bestWeek && bestWeek.profit > 0 },
    {
      id: 'multi-sport',
      rarity: 'uncommon',
      icon: 'globe',
      label: 'Multi-sport bettor',
      hint: 'Settle bets across 3 different sports.',
      earned: sportsCount >= 3
    },
    { id: 'high-roller', rarity: 'rare', icon: 'diamond', label: 'High roller', hint: 'Stake £50 or more on a single bet.', earned: maxStake >= 50 },
    {
      id: 'underdog',
      rarity: 'uncommon',
      icon: 'horse',
      label: 'Underdog win',
      hint: 'Win a bet at combined odds of 5.00 or higher.',
      earned: topOdds >= 5
    },
    // Rare: what a lot of punters never land.
    { id: 'fivefold', rarity: 'uncommon', icon: 'target', label: 'Five-fold landed', hint: 'Win a bet with 5 or more legs.', earned: accas.any >= 5 },
    { id: 'eightfold', rarity: 'rare', icon: 'diamond', label: 'Eight-fold landed', hint: 'Win a bet with 8 or more legs.', earned: accas.any >= 8 },
    { id: 'tenfold', rarity: 'legendary', icon: 'crown', label: 'Ten-fold club', hint: 'Win a bet with 10 or more legs.', earned: accas.any >= 10 },
    {
      id: 'fight-night-sweep',
      rarity: 'rare',
      icon: 'trophy',
      label: 'Fight night sweep',
      hint: 'Win a UFC or boxing accumulator of 6 or more fights.',
      earned: accas.fights >= 6
    },
    {
      id: 'whole-card',
      rarity: 'legendary',
      icon: 'crown',
      label: 'Whole card',
      hint: 'Win a UFC or boxing accumulator of 10 or more fights - a full card, every fight called.',
      earned: accas.fights >= 10
    },
    { id: 'longshot-20', rarity: 'rare', icon: 'horse', label: 'Longshot', hint: 'Win a bet at combined odds of 20.00 or higher.', earned: topOdds >= 20 },
    { id: 'longshot-100', rarity: 'legendary', icon: 'diamond', label: 'Lightning strike', hint: 'Win a bet at combined odds of 100.00 or higher.', earned: topOdds >= 100 }
  ]
}

// The earned badges, rarest first (ties keep catalog order) - what a profile shows.
export function earnedBadges(entries, limit = Infinity) {
  return computeAchievements(entries)
    .filter((a) => a.earned)
    .map((a, i) => ({ a, i }))
    .sort((x, y) => RARITY_RANK[y.a.rarity] - RARITY_RANK[x.a.rarity] || x.i - y.i)
    .map(({ a }) => ({ id: a.id, label: a.label, icon: a.icon, rarity: a.rarity }))
    .slice(0, limit)
}
