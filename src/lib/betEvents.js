// Fired after a bet is posted/saved from the global "+" sheet. The sheet navigates to the
// group it posted to, but if you're ALREADY on that group's page that navigation is a
// no-op - the page stays mounted with its old data - so pages that list bets listen for
// this and reload themselves.
export const BETS_CHANGED_EVENT = 'slipmates:bets-changed'

export function announceBetsChanged() {
  window.dispatchEvent(new Event(BETS_CHANGED_EVENT))
}
