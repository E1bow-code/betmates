// Shared between App.jsx (stashes the code from a /r/:code or /join/:code link) and
// AuthPage.jsx (consumes it at sign-up) - kept in its own module rather
// than exported from App.jsx to avoid a circular import (App.jsx renders
// AuthPage).
export const PENDING_REFERRAL_KEY = 'betmates:pendingReferralCode'
// Which channel a sign-up came from (?src=tiktok on the link) - see TipsterKitPage.
export const PENDING_SOURCE_KEY = 'betmates:pendingSignupSource'

// A friend code is short and alphanumeric; anything else in a link's ?ref= is dropped rather than trusted.
export function cleanReferralCode(raw) {
  const code = String(raw ?? '').trim()
  return /^[A-Za-z0-9]{3,16}$/.test(code) ? code.toUpperCase() : null
}

// Channel tags come off a URL anyone can edit, so they're an allowlist-shaped string, never free text.
export function cleanSource(raw) {
  const src = String(raw ?? '').trim().toLowerCase()
  return /^[a-z0-9_-]{1,24}$/.test(src) ? src : null
}

// ?src= is the in-app tag (Tipster Kit, Cup invites). ?utm_source= is what ads and some share tools
// append. Prefer src when both are present so a creator's own tag isn't overwritten by a generic UTM.
export function sourceFromSearch(search) {
  const params = new URLSearchParams(typeof search === 'string' ? search : '')
  return cleanSource(params.get('src')) || cleanSource(params.get('utm_source'))
}

function safeStorage() {
  try {
    return localStorage
  } catch {
    return null
  }
}

// Keep the tag until sign-up finishes. A later tagged link replaces an earlier one (last tagged visit
// wins); navigating to a page with no tag leaves the stored value alone.
export function persistSignupSource(src) {
  const cleaned = cleanSource(src)
  if (!cleaned) return null
  try {
    safeStorage()?.setItem(PENDING_SOURCE_KEY, cleaned)
  } catch {
    /* storage blocked - sign-up still works, just without the tag */
  }
  return cleaned
}

export function captureSignupSourceFromSearch(search) {
  const src = sourceFromSearch(search)
  if (src) persistSignupSource(src)
  return src
}

export function readPendingSignupSource() {
  try {
    return cleanSource(safeStorage()?.getItem(PENDING_SOURCE_KEY))
  } catch {
    return null
  }
}

export function clearPendingSignupSource() {
  try {
    safeStorage()?.removeItem(PENDING_SOURCE_KEY)
  } catch {
    /* ignore */
  }
}

// Where a creator posts. `key` is what ends up on the sign-up (profiles.signup_source).
export const CHANNELS = [
  { key: 'tiktok', label: 'TikTok' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'x', label: 'X' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'discord', label: 'Discord' }
]

/**
 * The link a creator shares. With a league (group invite code) it lands the follower in that league AND credits the
 * creator as the referrer; without one it's the plain referral link. `src` tags the channel.
 * @param {{origin: string, friendCode: string, leagueCode?: string|null, src?: string|null}} p
 */
export function creatorLink({ origin, friendCode, leagueCode = null, src = null }) {
  const tag = cleanSource(src)
  const params = new URLSearchParams()
  if (leagueCode) params.set('ref', friendCode)
  if (tag) params.set('src', tag)
  const qs = params.toString()
  const path = leagueCode ? `/join/${leagueCode}` : `/r/${friendCode}`
  return `${origin}${path}${qs ? `?${qs}` : ''}`
}

/**
 * Ready-to-post captions. Every one carries the 18+ line and none promises winnings - gambling-adjacent posts
 * in the UK have to be socially responsible, so that is built in rather than left to whoever copies it.
 * @param {{league: string, link: string, channel?: string|null}} p
 */
export function kitCaptions({ league, link, channel = null }) {
  const where = channel === 'tiktok' || channel === 'instagram' ? 'Link in bio.' : link
  const tail = '18+ only. Gamble responsibly. Slipmates only tracks bets - it never takes them.'
  return [
    { id: 'challenge', label: 'The challenge', text: `I'm running a free league on Slipmates. Log your bets, the leaderboard settles who's actually good. Think you can beat me? ${where}\n\n${tail}` },
    { id: 'proof', label: 'Prove your picks', text: `Every pick I post goes on a public record that settles itself. No deleting the losers. Follow along in "${league}": ${where}\n\n${tail}` },
    { id: 'weekly', label: 'Weekly league', text: `New week, new leaderboard. "${league}" is open - join, log your bets, see where you finish. ${where}\n\n${tail}` },
    { id: 'boxing-day', label: 'Boxing Day', text: `Boxing Day football challenge: one league, everyone's bets on the board, best record wins bragging rights. Join "${league}": ${where}\n\n${tail}` }
  ]
}
