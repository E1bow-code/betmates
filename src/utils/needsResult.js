// Open bets that should be over by now but are still "pending" - the ones worth asking "how did it go?" about.
// A bet the app can settle itself (a result it understands, in the scores feed) never gets here for long; this is
// for the rest: corners, cards and player props the final score can't settle, an event the feed doesn't carry,
// a bet logged with no kick-off time.
//
// Over when: every leg's kick-off is 3 hours back (a match, plus a margin); with no kick-off known (hand-typed or
// scanned), 12 hours after it was logged, so a bet logged the night before a match isn't nagged mid-game.
const HOUR = 60 * 60 * 1000
export const OVER_AFTER_KICKOFF_MS = 3 * HOUR
export const OVER_AFTER_LOGGED_MS = 12 * HOUR

export function isProbablyOver(entry, now = Date.now()) {
  const kickoffs = (entry.selections ?? [])
    .map((s) => (s?.kickoff ? new Date(s.kickoff).getTime() : NaN))
    .filter((t) => Number.isFinite(t))
  if (kickoffs.length) return kickoffs.every((t) => now - t >= OVER_AFTER_KICKOFF_MS)
  const created = entry.createdAt ? new Date(entry.createdAt).getTime() : NaN
  return Number.isFinite(created) && now - created >= OVER_AFTER_LOGGED_MS
}

// Oldest first - the one that's been waiting longest.
export function betsNeedingResult(entries, now = Date.now()) {
  return (entries ?? [])
    .filter((e) => e.status === 'open' && isProbablyOver(e, now))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
}

// A post (bet_posts: has a visibility) vs a private manual entry - they live in different tables.
export const isPost = (entry) => Boolean(entry.visibility)
