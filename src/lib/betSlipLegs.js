// Pure slip logic, split out of BetSlipContext so it can be tested.
//
// Two outcomes of the same market of the same match can't both come in (Arsenal AND Draw in a 1X2, Over AND Under
// 2.5 goals, two horses to win one race) - putting both on a slip gave an "accumulator" with a price that can never
// pay out. Like a bookmaker's slip, tapping a different outcome of a market you've already picked REPLACES that pick.
// Different markets of the same match (Arsenal to win + Over 2.5) still combine, as before.

export function legKey(leg) {
  return `${leg.event}|${leg.market}|${leg.selection}`
}

const EXCLUSIVE_MARKET_KEYS = new Set(['h2h', 'totals', 'btts', 'draw_no_bet', 'spreads', 'spread', 'double_chance', 'win'])
const EXCLUSIVE_LABEL = /^(1X2|Moneyline|Match Result|Win\b|Both Teams to Score|Draw No Bet|Over\/Under|Spread|Double Chance)/i

/** Does this leg's market have exactly one winning outcome? */
export function isExclusiveMarket(leg) {
  if (leg.marketKey) return EXCLUSIVE_MARKET_KEYS.has(String(leg.marketKey).toLowerCase())
  return EXCLUSIVE_LABEL.test(String(leg.market ?? ''))
}

/** The slip after tapping `leg`: remove it if it's already there, swap it in for a rival outcome, or add it. */
export function nextLegs(prev, leg) {
  const key = legKey(leg)
  if (prev.some((l) => legKey(l) === key)) return prev.filter((l) => legKey(l) !== key)
  const sameMarketIdx = isExclusiveMarket(leg) ? prev.findIndex((l) => l.event === leg.event && l.market === leg.market) : -1
  if (sameMarketIdx === -1) return [...prev, leg]
  return prev.map((l, i) => (i === sameMarketIdx ? leg : l))
}
