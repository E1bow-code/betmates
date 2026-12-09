// Home's "your mates' latest bets": the most recent posts across the groups you're in,
// newest first. Pure so it's testable; MatesActivity.jsx does the loading.
//
// Deliberately leaves the stake out - Home is a glance, and a member who kept their stake
// private shouldn't have it shown here either way - and caps how many rows it returns.
export function buildMatesActivity(groupData, currentUserId, limit = 6) {
  const rows = []
  for (const { group, posts, names } of groupData ?? []) {
    for (const post of posts ?? []) {
      const first = post.selections?.[0]
      if (!first) continue
      rows.push({
        id: post.id,
        groupId: group.id,
        groupName: group.name,
        userId: post.userId,
        name: post.userId === currentUserId ? 'You' : (names?.[post.userId] ?? 'Someone'),
        // Real name for the avatar initials ("You" would render as "YO").
        displayName: names?.[post.userId] ?? 'Someone',
        event: first.event,
        pick: first.selection,
        extraLegs: Math.max(0, (post.selections?.length ?? 1) - 1),
        // Combined price of the whole bet: the product of the leg prices (a total-odds multi stores
        // the total on leg 1 and 1.00 on the rest, so the product is right for both shapes).
        odds: post.selections.length > 1 ? post.selections.reduce((acc, s) => acc * s.odds, 1) : first.odds,
        status: post.status,
        createdAt: post.createdAt
      })
    }
  }
  return rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit)
}
