// Fight sports (UFC, boxing) are listed as one flat run of bouts, sorted by start time - so a card three weeks
// away sat directly under tomorrow's with nothing to tell them apart, and a card's own prelims and main card
// were one undifferentiated block. This groups the flat list into cards and, on a big card, labels the parts.
//
// What the feed gives us is only each bout's start time, no event name or card position, so both are inferred:
//   - A new card starts when the next bout is more than 12 hours after the previous one (cards run a few
//     hours; the next one is days away; a card can cross midnight, so it's a gap, not a calendar date).
//   - On a card of 6+ bouts the last 5 are the main card, the 5 before them the prelims, anything earlier the
//     early prelims. Smaller cards (boxing, or a card whose undercard has no odds yet) get no sub-headings.
//   - The last bout is the headliner.
const HOUR = 60 * 60 * 1000
export const CARD_GAP_MS = 12 * HOUR
export const MAIN_CARD_SIZE = 5
export const PRELIMS_SIZE = 5

const nameA = (f) => f.fighterA ?? f.participantA ?? ''
const nameB = (f) => f.fighterB ?? f.participantB ?? ''

export function groupFightCards(fights) {
  const sorted = [...(fights ?? [])].filter((f) => f.kickoff).sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff))
  const cards = []
  for (const fight of sorted) {
    const current = cards[cards.length - 1]
    const prev = current?.fights[current.fights.length - 1]
    if (current && new Date(fight.kickoff) - new Date(prev.kickoff) <= CARD_GAP_MS) current.fights.push(fight)
    else cards.push({ fights: [fight] })
  }
  return cards.map(({ fights: list }) => {
    const headliner = list[list.length - 1]
    const n = list.length
    let sections
    if (n > MAIN_CARD_SIZE) {
      const main = list.slice(n - MAIN_CARD_SIZE)
      const before = list.slice(0, n - MAIN_CARD_SIZE)
      const prelims = before.slice(Math.max(0, before.length - PRELIMS_SIZE))
      const early = before.slice(0, Math.max(0, before.length - PRELIMS_SIZE))
      sections = [
        ...(early.length ? [{ label: 'Early prelims', fights: early }] : []),
        { label: 'Prelims', fights: prelims },
        { label: 'Main card', fights: main }
      ]
    } else {
      sections = [{ label: null, fights: list }]
    }
    return {
      key: list[0].id ?? list[0].kickoff,
      startsAt: list[0].kickoff,
      headline: `${nameA(headliner)} v ${nameB(headliner)}`,
      count: n,
      sections
    }
  })
}

export function cardDayLabel(iso, locale = 'en-GB') {
  return new Date(iso).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
}
