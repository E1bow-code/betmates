// The "who's up" ranking shared by GroupFeedPage's per-group Leaderboard and
// HomePage's rank teaser - both rank a group's members by total settled
// profit, not ROI (see tipsters.js for the ROI-based public-tipster board -
// a deliberately different ranking for a deliberately different, public-
// reputation context). Extracted so the two callers can't drift apart -
// this used to be inline in Leaderboard.jsx alone.
import { computeStats, computeStreak } from './trackerStats.js'
import { isWithinWindow, isWithinPeriod } from './dateWindows.js'
import { clvSummary } from './clv.js'

// `sport` narrows the board to one sport's bets ('football', 'ufc', 'boxing'...)
// so a group can crown a best football punter separately from its best UFC one;
// 'all' (the default) keeps every existing caller's behaviour. The win STREAK
// stays all-sports on purpose - it's "right now" form, not a per-sport stat.
// ROI ranks people by return per £ staked, so a £2 punter and a £200 punter compete on skill, not bankroll.
// ROI on a couple of bets is noise (one lucky 20/1 tops it), so it needs this many won/lost bets to rank.
export const MIN_DECIDED_FOR_ROI = 3

// rankBy: 'profit' (default - total £ up/down) or 'roi' (stake-neutral, with the minimum above).
export function computeGroupLeaderboard(posts, memberNames, window = 'all', sport = 'all', rankBy = 'profit') {
  const byUser = new Map()
  // A member's current win streak is "right now", not "within the ranking
  // window", so it's computed off their whole group history (all posts,
  // stake-hidden included - a win is a win regardless of whether the stake
  // was shown) rather than the window-and-stake-filtered set the P&L ranks on.
  const allByUser = new Map()
  for (const post of posts) {
    if (!allByUser.has(post.userId)) allByUser.set(post.userId, [])
    allByUser.get(post.userId).push(post)
    if (post.stakeHidden) continue // no visible stake -> no real P&L to rank on
    if (sport !== 'all' && post.sport !== sport) continue
    if (post.settledAt && !isWithinWindow(post.settledAt, window)) continue
    if (!byUser.has(post.userId)) byUser.set(post.userId, [])
    byUser.get(post.userId).push(post)
  }

  return [...byUser.entries()]
    .map(([userId, userPosts]) => {
      const streak = computeStreak(allByUser.get(userId) ?? [])
      return {
        userId,
        name: memberNames[userId] ?? 'Someone',
        ...computeStats(userPosts),
        // 0 unless the current run is wins - the flame badge only lights on a win streak
        winStreak: streak.type === 'won' ? streak.count : 0
      }
    })
    // decidedCount (won/lost), not settledCount: a void is a non-result, so a member whose only
    // settled bet was voided isn't a contender yet (it showed them at £0 and counted them toward
    // "two people settled" for winner of the week).
    .filter((row) => row.decidedCount > 0)
    .filter((row) => rankBy !== 'roi' || (row.decidedCount >= MIN_DECIDED_FOR_ROI && row.roi !== null))
    .sort((a, b) => (rankBy === 'roi' ? b.roi - a.roi || b.profit - a.profit : b.profit - a.profit))
    .map((row, i) => ({ ...row, rank: i + 1 }))
}

// "Who's actually beating the market" instead of "who's up" - profit
// rewards variance as much as skill (a couple of lucky longshots can top
// the table); CLV can't be fluked the same way, since it's the price you
// struck vs. the market's own closing line, not whether the bet won.
// Same by-user grouping/window filtering as computeGroupLeaderboard above,
// scored via clvSummary (src/utils/clv.js) instead of computeStats -
// members below clvSummary's own minSample gate don't appear at all,
// same "omit rather than show a noisy 1-bet figure" rule the rest of this
// app's stats already follow. Deliberately does NOT drop stakeHidden posts
// the way the profit board does - CLV is about the price struck, not the
// money behind it, so a hidden stake still has a real, comparable price.
export function computeGroupClvLeaderboard(posts, memberNames, closes, window = 'all') {
  const byUser = new Map()
  for (const post of posts) {
    // Window an open bet on when it was PLACED (createdAt), not settlement -
    // CLV is about the price struck, and an open bet has a struck price but no
    // settledAt. The old guard only checked `settledAt`, so open bets skipped
    // the window entirely: a "past 7 days" CLV board silently kept every open
    // bet regardless of age. Settled bets still window on settledAt exactly as
    // before (and window='all' keeps everything, so the season path is untouched).
    if (!isWithinWindow(post.settledAt ?? post.createdAt, window)) continue
    if (!byUser.has(post.userId)) byUser.set(post.userId, [])
    byUser.get(post.userId).push(post)
  }

  return [...byUser.entries()]
    .map(([userId, userPosts]) => ({ userId, name: memberNames[userId] ?? 'Someone', clv: clvSummary(userPosts, closes) }))
    .filter((row) => row.clv)
    .sort((a, b) => b.clv.avgPct - a.clv.avgPct)
    .map((row, i) => ({ ...row, rank: i + 1 }))
}

// netlify/functions/season-rollover.js's core decision: who was #1 by
// profit in a group (or, for the global season, across every public post -
// callers just pass the whole app's public posts as if it were one big
// group) for a calendar month that's already finished. Filters to the
// period first, then hands off to computeGroupLeaderboard itself with
// window='all' - the period boundary is drawn exactly once, here, rather
// than composing two different kinds of date filtering in the same call
// and risking them fighting each other. Returns null (not an empty row)
// when nobody settled anything that month, so a dead group doesn't get an
// empty trophy - same "omit rather than show nothing meaningful" rule
// computeGroupClvLeaderboard already follows for a thin sample.
export function computeSeasonWinner(posts, memberNames, period) {
  const periodPosts = posts.filter((post) => isWithinPeriod(post.settledAt, period))
  const rows = computeGroupLeaderboard(periodPosts, memberNames, 'all')
  return rows[0] ?? null
}

// The CLV twin of computeSeasonWinner: the month's "sharpest tipster" - #1 by
// average closing line value - for season-rollover.js to archive alongside the
// profit champion. Same period-filter-then-rank shape, but via
// computeGroupClvLeaderboard (which needs the closing-line map). Returns null
// when nobody clears clvSummary's sample gate that month, so a month with thin
// CLV data simply has no sharpest-tipster award rather than a noisy one - the
// same reason season-rollover writes a null clv_winner there.
export function computeSeasonClvWinner(posts, memberNames, closes, period) {
  const periodPosts = posts.filter((post) => isWithinPeriod(post.settledAt, period))
  const rows = computeGroupClvLeaderboard(periodPosts, memberNames, closes, 'all')
  return rows[0] ?? null
}

// Sports that actually have a settled, visible-stake bet in this group, most
// bets first - drives which sport chips the leaderboard offers (no chip for a
// sport nobody's bet on, and no chips at all for a single-sport group).
export function leaderboardSports(posts) {
  const counts = new Map()
  for (const post of posts) {
    if (post.stakeHidden || !post.sport || !['won', 'lost', 'void'].includes(post.status)) continue
    counts.set(post.sport, (counts.get(post.sport) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([sport]) => sport)
}
