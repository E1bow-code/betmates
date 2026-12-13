// A bet that lots of mates have copied earns a flame in the corner of its ticket - the "this one's getting backed" signal.
// It's automatic, driven by the real copy count, rather than a reaction someone taps (a flame button said nothing
// anyone could trust). Pure so BetCard and its test share one rule.
export const POPULAR_COPIES = 3
export const HOT_COPIES = 10

/** @param {number} copyCount @returns {{level: 1|2, label: string}|null} */
export function popularTier(copyCount) {
  const n = Number(copyCount) || 0
  if (n >= HOT_COPIES) return { level: 2, label: 'Hot pick' }
  if (n >= POPULAR_COPIES) return { level: 1, label: 'Popular' }
  return null
}
