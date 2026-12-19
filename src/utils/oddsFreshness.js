// One honest line about how old the football prices on screen are. The odds list is served from a saved copy
// (refreshed a couple of times a day to stay inside the free provider allowance), so without this an old price
// looks live. Returns null when there's nothing useful to say.
const timeOf = (/** @type {Date} */ d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const dayTimeOf = (/** @type {Date} */ d) => `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${timeOf(d)}`

/**
 * @param {{source?: string|null, updatedAt?: string|null}|null|undefined} meta
 * @param {number} [now]
 * @returns {string|null}
 */
export function oddsFreshnessNote(meta, now = Date.now()) {
  if (!meta) return null
  if (meta.source === 'mock') return 'Sample prices - live odds are unavailable right now.'
  if (meta.source === 'espn') return 'Prices from one bookmaker (DraftKings, via ESPN) - a guide only.'
  const at = meta.updatedAt ? new Date(meta.updatedAt) : null
  if (!at || Number.isNaN(at.getTime())) return null
  const ageH = (now - at.getTime()) / 3_600_000
  if (ageH < 6) return `Odds updated ${timeOf(at)}`
  if (ageH < 24) return `Odds updated ${timeOf(at)} - prices may have moved.`
  return `Odds last updated ${dayTimeOf(at)} - they may have moved.`
}
