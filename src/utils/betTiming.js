// When does a bet "start"? Its earliest leg kick-off, when a leg was picked from the odds board (those
// carry selections[].kickoff). Typed/scanned bets have no kick-off time, so nothing can be said about them.
export function earliestKickoff(selections) {
  let earliest = null
  for (const leg of selections ?? []) {
    const t = leg?.kickoff ? new Date(leg.kickoff).getTime() : NaN
    if (Number.isFinite(t) && (earliest === null || t < earliest)) earliest = t
  }
  return earliest
}

// True only when we KNOW it was logged before the match started: there's a kick-off time and the
// bet was created before it. Never true for a bet with no kick-off time - absence of proof isn't proof.
export function loggedBeforeKickoff(post) {
  const kickoff = earliestKickoff(post?.selections)
  if (kickoff === null || !post?.createdAt) return false
  return new Date(post.createdAt).getTime() < kickoff
}
