import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { isIOS, isStandalone } from '../lib/platform.js'
import { useInstallPrompt } from '../lib/useInstallPrompt.js'
import { promptInstall } from '../lib/installPrompt.js'
import InstallGuide from './InstallGuide.jsx'
import { DownloadIcon, XIcon } from './icons/Icons.jsx'
import { isDemoMode } from '../lib/supabaseClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import * as dataStore from '../lib/dataStore.js'

const DISMISSED_KEY = 'betmates:installBannerDismissed'

// One nudge onto the home screen, tailored per platform:
//   - Chrome/Edge/Android: a real one-tap "Install" (fires the native prompt)
//   - iOS Safari: the manual Share -> Add to Home Screen guide (no API there)
//   - already installed, or a browser that offers neither: nothing, rather
//     than a dead banner.
export default function InstallGuideBanner() {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) === '1')
  const canInstall = useInstallPrompt()
  const { pathname } = useLocation()
  const { user } = useAuth()
  // Not before the person has logged their first bet: a three-step install card took about half of a new user's first
  // screen, above the thing they came to do. null = not known yet (shown as nothing).
  const [hasLogged, setHasLogged] = useState(null)
  const considering = pathname === '/dashboard' && !dismissed && !isStandalone() && !isDemoMode && (canInstall || isIOS())
  const userId = user?.id
  useEffect(() => {
    if (!considering || !userId) return
    let cancelled = false
    Promise.all([dataStore.listBetPostsByUser(userId), dataStore.listManualEntries(userId)])
      .then(([posted, manual]) => !cancelled && setHasLogged(posted.length + manual.length > 0))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [considering, userId])

  // Demo mode is a throwaway session - installing it makes no sense, so no nudge.
  // Only on Home: a three-step instruction card above the content of every page (odds, groups, tracker...) got in the
  // way of whatever the person had actually come to do.
  if (pathname !== '/dashboard' || dismissed || isStandalone() || isDemoMode || !hasLogged) return null
  const showNative = canInstall
  const showIos = !canInstall && isIOS()
  if (!showNative && !showIos) return null

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, '1')
    setDismissed(true)
  }

  async function install() {
    const outcome = await promptInstall()
    // Accepted -> it's installing, so retire the banner. Dismissed -> leave it
    // up; they can try again or close it themselves.
    if (outcome === 'accepted') dismiss()
  }

  return (
    <div className="install-banner">
      <div className="install-banner-header">
        <strong className={showNative ? 'icon-row' : undefined}>
          {showNative ? (
            <>
              <DownloadIcon width={16} height={16} /> Install Slipmates
            </>
          ) : (
            'Add Slipmates to your Home Screen'
          )}
        </strong>
        <button className="install-banner-close" onClick={dismiss} aria-label="Dismiss">
          <XIcon width={14} height={14} />
        </button>
      </div>
      {showNative ? (
        <>
          <p className="hint">Full-screen app with push alerts, one tap — no App Store needed.</p>
          <button className="btn btn-primary btn-small install-banner-cta" onClick={install}>
            Install app
          </button>
        </>
      ) : (
        <>
          <InstallGuide />
          <p className="hint">You can find these steps again anytime in Account.</p>
        </>
      )}
    </div>
  )
}
