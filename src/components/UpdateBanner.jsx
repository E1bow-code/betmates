import { useEffect, useState } from 'react'
import { watchForAppUpdate } from '../lib/swUpdate.js'

// "A new version is ready" - shown when the service worker has swapped in a newer build under a page that's still
// running the old one (see src/lib/swUpdate.js for why that happens). A tap reloads into the new version; it's never
// automatic, so someone halfway through logging a bet doesn't lose it.
export default function UpdateBanner() {
  const [ready, setReady] = useState(false)
  useEffect(() => watchForAppUpdate({ onUpdate: () => setReady(true) }), [])
  if (!ready) return null
  return (
    <div className="update-banner" role="status">
      <span>A new version of Slipmates is ready.</span>
      <button type="button" className="btn btn-primary btn-small" onClick={() => window.location.reload()}>
        Refresh
      </button>
    </div>
  )
}
