// Who decided a bet's result, and what the poster is allowed to do about it. Mirrors the database rules in schema.sql
// ('Who may settle a bet') so the app never offers a button the database would refuse - the database is the one that
// enforces them; this is the app's view of the same rules, and what the boards count.
//
//   settledBy: 'auto'   - the settling code did it, from a real result
//              'legacy' - settled before this was tracked (counted: nothing says it was a hand mark)
//              'author' - the poster marked it by hand
//              null     - still open (or an old local row)

const HOUR = 60 * 60 * 1000
/** A listed-match bet whose result can't be read may be voided by its poster this long after kick-off. */
export const VOID_AFTER_MS = 72 * HOUR
/** A bet with no kick-off time starts this long after it was logged (same 10-minute rule as the bet lock). */
const NO_KICKOFF_GRACE_MS = 10 * 60 * 1000

/** Picked from the game list: a leg carries the id of a listed match, so the results feed can find it. */
export function isFixtureBacked(post) {
  return (post?.selections ?? []).some((leg) => Boolean(leg?.eventId))
}

/** When the bet starts: its earliest leg kick-off, or 10 minutes after it was logged if it has none. */
export function betStartsAt(post) {
  let earliest = null
  for (const leg of post?.selections ?? []) {
    const t = leg?.kickoff ? new Date(leg.kickoff).getTime() : NaN
    if (Number.isFinite(t) && (earliest === null || t < earliest)) earliest = t
  }
  if (earliest !== null) return earliest
  const created = post?.createdAt ? new Date(post.createdAt).getTime() : NaN
  return Number.isFinite(created) ? created + NO_KICKOFF_GRACE_MS : null
}

/** Is this settled result one the boards count by default? (Open bets have no result to count.) */
export function isVerifiedResult(post) {
  return post?.status !== 'open' && post?.settledBy !== 'author'
}

/** Drop the hand-marked results: what every board counts unless a group chooses to include them. */
export function withoutHandMarked(posts) {
  return (posts ?? []).filter((p) => p.settledBy !== 'author')
}

/** How many of these posts were settled by their poster. */
export function handMarkedCount(posts) {
  return (posts ?? []).filter((p) => p.status !== 'open' && p.settledBy === 'author').length
}

/**
 * What the poster can do about an open bet's result.
 *   { kind: 'none' }                    - not open, nothing to mark
 *   { kind: 'any' }                     - typed in by hand: they may mark won / lost / void (stamped as hand-marked)
 *   { kind: 'system' }                  - picked from the list: the result comes from the real score, no button
 *   { kind: 'void-only' }               - picked from the list, 72h past kick-off with no result found: void only
 * @param {number} [now]
 */
export function markOptions(post, now = Date.now()) {
  if (!post || post.status !== 'open') return { kind: 'none' }
  if (!isFixtureBacked(post)) return { kind: 'any' }
  const start = betStartsAt(post)
  if (start !== null && now >= start + VOID_AFTER_MS) return { kind: 'void-only' }
  return { kind: 'system' }
}
