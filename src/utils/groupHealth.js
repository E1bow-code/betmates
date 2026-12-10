// "Is the product working for groups?" - the numbers that matter for a friends' leaderboard, as opposed to
// signups. A group is the unit: it only has a leaderboard if 3+ people log bets, and it only has a
// future if that is still true weeks later. Pure so it's testable; admin-analytics.js feeds it rows.
//
//   activated   - 3+ members AND 3+ different members logged a bet in the group within a week of it being created
//   activeNow   - 2+ different members logged a bet in the group in the last 7 days
//   survived    - (of groups 4+ weeks old) 2+ different members logged a bet at least 3 weeks after creation:
//                 the group is still alive after the novelty has worn off. This is the headline.
const DAY = 24 * 60 * 60 * 1000

function distinctLoggers(posts) {
  return new Set(posts.map((p) => p.user_id)).size
}

export function computeGroupHealth(groups, members, posts, now = Date.now()) {
  const membersByGroup = new Map()
  for (const m of members ?? []) {
    if (!membersByGroup.has(m.group_id)) membersByGroup.set(m.group_id, 0)
    membersByGroup.set(m.group_id, membersByGroup.get(m.group_id) + 1)
  }
  const postsByGroup = new Map()
  for (const p of posts ?? []) {
    if (!p.group_id) continue
    if (!postsByGroup.has(p.group_id)) postsByGroup.set(p.group_id, [])
    postsByGroup.get(p.group_id).push(p)
  }

  const out = { totalGroups: 0, withThreeMembers: 0, activated: 0, activeNow: 0, olderThanFourWeeks: 0, survived: 0 }
  for (const g of groups ?? []) {
    out.totalGroups += 1
    const created = new Date(g.created_at).getTime()
    const groupPosts = postsByGroup.get(g.id) ?? []
    const memberCount = membersByGroup.get(g.id) ?? 0
    if (memberCount >= 3) out.withThreeMembers += 1

    const early = groupPosts.filter((p) => new Date(p.created_at).getTime() - created <= 7 * DAY)
    if (memberCount >= 3 && distinctLoggers(early) >= 3) out.activated += 1

    const recent = groupPosts.filter((p) => now - new Date(p.created_at).getTime() <= 7 * DAY)
    if (distinctLoggers(recent) >= 2) out.activeNow += 1

    if (now - created >= 28 * DAY) {
      out.olderThanFourWeeks += 1
      const late = groupPosts.filter((p) => new Date(p.created_at).getTime() - created >= 21 * DAY)
      if (distinctLoggers(late) >= 2) out.survived += 1
    }
  }
  return out
}
