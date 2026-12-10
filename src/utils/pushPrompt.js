// When to ask for push notifications. The old flow only existed as a checkbox on the Account page, so
// almost nobody ever found it. This decides when a friendly, one-tap card is worth showing instead.
export const PUSH_PROMPT_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000

// Returns 'enable' (show the one-tap card), 'install' (iPhone in a browser tab: push only works from an
// installed home-screen app, so point at that first) or null (say nothing).
//
// Quiet by design: only once the person has done something (joined a group or logged a bet), never in
// demo mode, never after they've said yes or no (the browser remembers 'denied'; asking again just
// annoys), and a "Not now" is respected for two weeks.
export function pushPromptMode({ supported, ios, standalone, permission, dismissedAt, hasActivity, demo, now = Date.now() }) {
  if (demo || !hasActivity) return null
  if (permission === 'granted' || permission === 'denied') return null
  if (dismissedAt && now - dismissedAt < PUSH_PROMPT_COOLDOWN_MS) return null
  if (supported) return 'enable'
  if (ios && !standalone) return 'install'
  return null
}

// Turning notifications on is the moment someone opts in, so also switch on the two low-noise,
// high-value ones (your bet settled; the Sunday recap) unless they've explicitly set them already.
// Without this they'd have a push subscription but every retention pref off, so the scheduled jobs
// would never send anything. Never overrides a choice the user already made.
export function defaultPrefsOnEnable(current) {
  const prefs = { ...(current ?? {}) }
  let changed = false
  for (const key of ['betSettled', 'weeklyRecap']) {
    if (prefs[key] === undefined) {
      prefs[key] = true
      changed = true
    }
  }
  return { prefs, changed }
}
