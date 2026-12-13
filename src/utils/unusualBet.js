// A fixed "does that look right?" check run before a bet is logged. The leaderboards are trust-based and rank on
// profit, so one stray zero (a £5 stake typed as £5000) or a price typo (2.5 typed as 250) would top a board for
// good. This doesn't block anything - real big bets exist - it just makes the person confirm the number first.
export const UNUSUAL_STAKE = 1000
export const UNUSUAL_ODDS = 200 // decimal; 199/1 and longer

/**
 * @param {{stake?: number|null, odds?: number|null}} bet decimal odds
 * @returns {string|null} a plain-English question to put in a confirm box, or null when nothing looks off
 */
export function unusualBetMessage({ stake, odds }) {
  const big = Number.isFinite(stake) && /** @type {number} */ (stake) >= UNUSUAL_STAKE
  const long = Number.isFinite(odds) && /** @type {number} */ (odds) >= UNUSUAL_ODDS
  if (big && long) return `£${Number(stake).toLocaleString('en-GB')} at odds of ${odds} is a huge bet. Is that right?`
  if (big) return `£${Number(stake).toLocaleString('en-GB')} is a big stake. Is that right?`
  if (long) return `Odds of ${odds} is a very long shot. Is that right?`
  return null
}
