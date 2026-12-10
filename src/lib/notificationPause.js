// "Pause all notifications" - a one-tap mute for 24 hours or a week, stored as notification_prefs.pausedUntil
// (an ISO timestamp). Enforced on the SERVER (netlify/functions/_pushGate.js), not in the service worker:
// iPhones revoke a site's push permission if it receives a push and shows nothing, so dropping them
// client-side isn't an option. Pure so it's shared by the Account page and the functions.
export const PAUSE_OPTIONS = [
  { key: '24h', label: '24 hours', ms: 24 * 60 * 60 * 1000 },
  { key: '7d', label: '7 days', ms: 7 * 24 * 60 * 60 * 1000 }
]

export function isPaused(prefs, now = Date.now()) {
  const until = Date.parse(prefs?.pausedUntil)
  return Number.isFinite(until) && until > now
}

// Returns the new prefs with the pause set (optionKey) or cleared (null).
export function withPause(prefs, optionKey, now = Date.now()) {
  const next = { ...(prefs ?? {}) }
  const option = PAUSE_OPTIONS.find((o) => o.key === optionKey)
  if (option) next.pausedUntil = new Date(now + option.ms).toISOString()
  else delete next.pausedUntil
  return next
}
