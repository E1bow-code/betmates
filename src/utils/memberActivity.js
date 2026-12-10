// Who's been logging? For the organiser: the thing that kills a friends' leaderboard is the people who quietly
// stop logging, and the organiser is the one who has to notice. Rolling 7 days by when a bet was LOGGED.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function memberActivity(posts, members, now = Date.now()) {
  const byUser = new Map(members.map((m) => [m.id, { id: m.id, name: m.displayName, betsThisWeek: 0, lastBetAt: null }]))
  for (const post of posts ?? []) {
    const row = byUser.get(post.userId)
    if (!row) continue
    const at = new Date(post.createdAt).getTime()
    if (!Number.isFinite(at)) continue
    if (at >= now - WEEK_MS) row.betsThisWeek += 1
    if (row.lastBetAt === null || at > row.lastBetAt) row.lastBetAt = at
  }
  return [...byUser.values()]
}

// "No bets this week" / "3 bets this week" / "last bet 12d ago" - short enough to sit beside a name.
export function activityLabel(row, now = Date.now()) {
  if (row.betsThisWeek > 0) return `${row.betsThisWeek} ${row.betsThisWeek === 1 ? 'bet' : 'bets'} this week`
  if (row.lastBetAt === null) return 'no bets yet'
  const days = Math.max(1, Math.floor((now - row.lastBetAt) / 86400000))
  return `last bet ${days}d ago`
}

// Names for the nudge: members with no bet this week, never the person sending it.
export function quietMembers(rows, excludeUserId) {
  return rows.filter((r) => r.betsThisWeek === 0 && r.id !== excludeUserId)
}

export function nudgeText(groupName, quiet, url) {
  const names = quiet.map((r) => r.name)
  const who = names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
  return `${groupName}: ${who} - nothing logged this week yet. Log your bets so the board is fair! ${url}`
}
