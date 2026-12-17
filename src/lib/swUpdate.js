// Tells the app when a newer version has been downloaded, and goes looking for one when the app is reopened.
//
// Why this exists: the service worker (src/sw.js) already installs a new version quietly and takes over at once
// (skipWaiting + clientsClaim), but the page that is already open keeps running the OLD code until it is reloaded.
// A phone app that's switched away from and back to is never reloaded, and browsers only look for a new service worker
// on a real page load - so someone could sit on last week's version for days and, worse, never be told. This closes
// both gaps: it re-checks when the app comes back to the foreground, and reports when the new version has taken over
// so the UI can offer a one-tap refresh (never an automatic reload - that could wipe a half-typed bet).

export const UPDATE_CHECK_MIN_GAP_MS = 10 * 60 * 1000

/** Throttle for the "look for an update" check: first check always, then at most once per `minGapMs`. */
export function shouldCheckForUpdate(lastCheckedAt, now, minGapMs = UPDATE_CHECK_MIN_GAP_MS) {
  return !Number.isFinite(lastCheckedAt) || now - lastCheckedAt >= minGapMs
}

/**
 * Start watching. `onUpdate` fires once a new service worker has taken over a page that was already controlled by an
 * old one (the first-ever install is not an "update"). Returns a stop function. No-ops where service workers are
 * unavailable (some in-app browsers, private tabs, the dev server).
 * @param {{ onUpdate: () => void, now?: () => number }} opts
 */
export function watchForAppUpdate({ onUpdate, now = Date.now }) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {}
  const sw = navigator.serviceWorker
  const hadController = Boolean(sw.controller)
  let last = NaN
  let fired = false

  const onControllerChange = () => {
    if (!hadController || fired) return
    fired = true
    onUpdate()
  }
  const check = () => {
    if (document.visibilityState === 'hidden' || !shouldCheckForUpdate(last, now())) return
    last = now()
    // update() re-fetches sw.js; if its bytes changed the browser installs it, and controllerchange follows.
    sw.getRegistration().then((reg) => reg?.update()).catch(() => {})
  }

  sw.addEventListener('controllerchange', onControllerChange)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  check()
  return () => {
    sw.removeEventListener('controllerchange', onControllerChange)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('online', check)
  }
}
