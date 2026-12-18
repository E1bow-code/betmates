// The public profile page asks /api/public-profile, which reads the real database. With no backend (the "Try it
// without an account" demo and the no-keys local mode) the people on screen only exist in this browser, so that call
// always came back "No profile found for that code" - tapping Jess on the demo leaderboard led to a dead end. This
// builds the same response from the local data instead. Pure (localPublicProfile.test.js).
import { computeStats } from '../utils/trackerStats.js'
import { earnedBadges } from '../utils/achievements.js'

/**
 * @param {{ id: string, displayName: string, avatarUrl?: string|null }} user
 * @param {any[]} posts that person's bet posts (local camelCase shape)
 */
export function buildLocalProfile(user, posts) {
  // Same rule as the server function: stakes the person hid never feed the numbers.
  const shown = posts.filter((p) => !p.stakeHidden && p.settledBy !== 'author') // a hand-marked result isn't one we checked
  const stats = computeStats(shown.map((p) => ({ stake: p.stake, status: p.status, potentialReturn: p.potentialReturn })))
  const badges = earnedBadges(
    shown.map((p) => ({ stake: p.stake, status: p.status, potentialReturn: p.potentialReturn, sport: p.sport, selections: p.selections ?? [], settledAt: p.settledAt, createdAt: p.createdAt })),
    8
  )
  const earliest = posts.map((p) => p.createdAt).filter(Boolean).sort()[0]
  const recent = shown
    .filter((p) => p.status === 'won' || p.status === 'lost')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5)
    .map((p) => ({ event: p.selections?.[0]?.event ?? 'Bet', sport: p.sport, status: p.status }))
  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? null,
    memberSince: earliest ?? new Date().toISOString(),
    referralCount: 0,
    stats,
    badges,
    titles: [],
    recent
  }
}
