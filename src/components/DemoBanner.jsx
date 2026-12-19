import { isDemoMode, exitDemo } from '../lib/demoMode.js'

// Pinned strip shown only in "Try it without an account" mode: says plainly
// that nothing is saved and gives a one-tap way to make it real. position:fixed
// (not sticky) so the Create free account CTA stays on screen while the demo
// feed scrolls - sticky lost the CTA on desktop when a parent overflowed.
export default function DemoBanner() {
  if (!isDemoMode) return null
  return (
    <>
      <div className="demo-banner" role="status">
        <span>
          <strong>Demo</strong> - sample mates and bets, nothing is saved.
        </span>
        <button type="button" className="btn btn-primary btn-small" onClick={exitDemo}>
          Create free account
        </button>
      </div>
      <div className="demo-banner-spacer" aria-hidden="true" />
    </>
  )
}
