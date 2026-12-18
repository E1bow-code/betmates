// Editing a scan that was split into separate bets: [{ event, legs: [{ market, selection }], odds, stake }].
// A bookmaker's "My Bets" list prints one card per bet, but a flat read of it can't tell where one card ends - so two
// bets on the same match come out looking like one bet builder. These helpers let the person fix what the scanner got
// wrong (every field editable, a leg split out into its own bet, two cards merged) instead of saving a guess.
// Pure, no React, so each rule is tested (separateBets.test.js).

const sameEvent = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()

/** @typedef {{ market: string, selection: string }} BetLeg */
/** @typedef {{ event: string, legs: BetLeg[], odds: string, stake: string }} SeparateBet */

/** @param {SeparateBet[]} bets */
export function setBetEvent(bets, i, event) {
  return bets.map((b, idx) => (idx === i ? { ...b, event } : b))
}

/** @param {SeparateBet[]} bets @param {'market'|'selection'} field */
export function setBetLeg(bets, i, k, field, value) {
  return bets.map((b, idx) => (idx === i ? { ...b, legs: b.legs.map((l, j) => (j === k ? { ...l, [field]: value } : l)) } : b))
}

/** Remove one selection; a bet left with none is removed altogether. */
export function removeBetLeg(bets, i, k) {
  return bets.flatMap((b, idx) => {
    if (idx !== i) return [b]
    const legs = b.legs.filter((_, j) => j !== k)
    return legs.length ? [{ ...b, legs }] : []
  })
}

/** Pull selection k out of a multi-selection bet into a bet of its own (same match; price and stake to be entered). */
export function splitBetLeg(bets, i, k) {
  const b = bets[i]
  if (!b || b.legs.length < 2) return bets
  const leg = b.legs[k]
  const rest = { ...b, legs: b.legs.filter((_, j) => j !== k) }
  return [...bets.slice(0, i), rest, { event: b.event, legs: [leg], odds: '', stake: '' }, ...bets.slice(i + 1)]
}

/** Two cards on the same match can be one bet builder: offer to combine a card with the one above it. */
export function canMergeUp(bets, i) {
  return i > 0 && sameEvent(bets[i - 1].event, bets[i].event)
}

/** Fold card i into the one above (its price and stake are dropped - the bet builder has one price, the upper card's). */
export function mergeBetUp(bets, i) {
  if (!canMergeUp(bets, i)) return bets
  const merged = { ...bets[i - 1], legs: [...bets[i - 1].legs, ...bets[i].legs] }
  return [...bets.slice(0, i - 1), merged, ...bets.slice(i + 1)]
}

/** The first thing wrong with the cards, in words, or null when each has an event and every selection is filled in. */
export function separateBetsProblem(bets) {
  for (const [i, b] of bets.entries()) {
    const label = `Bet ${i + 1}`
    if (!String(b.event ?? '').trim()) return `${label} needs an event (e.g. Arsenal v Chelsea).`
    for (const l of b.legs) {
      if (!String(l.market ?? '').trim() || !String(l.selection ?? '').trim()) return `${label} (${b.event}) has a selection missing its market or pick - fill it in or remove it.`
    }
  }
  return null
}
