import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import { isPushSupported, subscribeToPush } from '../lib/push.js'
import { isIOS, isStandalone } from '../lib/platform.js'
import { isDemoMode } from '../lib/supabaseClient.js'
import { pushPromptMode, defaultPrefsOnEnable } from '../utils/pushPrompt.js'
import InstallGuide from './InstallGuide.jsx'

const DISMISSED_KEY = 'betmates:pushPromptDismissedAt'

function readDismissedAt() {
  try {
    return Number(localStorage.getItem(DISMISSED_KEY)) || 0
  } catch {
    return 0
  }
}

// A one-tap, friendly ask for push notifications at a sensible moment (after the person has joined a
// group or logged a bet) instead of leaving it as a checkbox buried on the Account page. On an iPhone
// in a browser tab push can't work at all, so it points at "Add to Home Screen" first.
export default function PushPrompt({ hasActivity }) {
  const { user, updateNotificationPrefs } = useAuth()
  const { showToast } = useToast()
  const [dismissedAt, setDismissedAt] = useState(readDismissedAt)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [showGuide, setShowGuide] = useState(false)

  const mode = pushPromptMode({
    supported: isPushSupported(),
    ios: isIOS(),
    standalone: isStandalone(),
    // iOS Safari in a normal tab has no Notification API at all - that's the 'install first' case, not 'denied'.
    permission: typeof Notification === 'undefined' ? 'default' : Notification.permission,
    dismissedAt,
    hasActivity,
    demo: isDemoMode
  })
  if (!mode || done) return null

  function dismiss() {
    const now = Date.now()
    try {
      localStorage.setItem(DISMISSED_KEY, String(now))
    } catch {
      /* ignore */
    }
    setDismissedAt(now)
  }

  // Must run inside the tap itself - browsers refuse to show the permission prompt otherwise.
  async function enable() {
    setBusy(true)
    try {
      const sub = await subscribeToPush()
      await dataStore.savePushSubscription(user.id, sub)
      const { prefs, changed } = defaultPrefsOnEnable(user.notificationPrefs)
      if (changed) await updateNotificationPrefs(prefs)
      setDone(true)
      showToast("Notifications on - we'll ping you when a bet settles")
    } catch {
      dismiss() // they said no (or it failed): don't nag
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="push-prompt" aria-label="Turn on notifications">
      <div className="push-prompt-text">
        <strong>{mode === 'install' ? 'Get pings when your mates post' : 'Get a ping when your bet settles'}</strong>
        <span>
          {mode === 'install'
            ? 'On iPhone, add Slipmates to your Home Screen first, then you can turn notifications on.'
            : 'And when your mates post a bet or the weekly winner lands. No spam - you can change it any time in Account.'}
        </span>
      </div>
      {mode === 'install' && showGuide && <InstallGuide />}
      <div className="push-prompt-actions">
        {mode === 'install' ? (
          <button type="button" className="btn btn-primary btn-small" onClick={() => setShowGuide((v) => !v)}>
            {showGuide ? 'Hide steps' : 'Show me how'}
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-small" onClick={enable} disabled={busy}>
            {busy ? 'Turning on…' : 'Turn on'}
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-small" onClick={dismiss}>
          Not now
        </button>
      </div>
    </section>
  )
}
