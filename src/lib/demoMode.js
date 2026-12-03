import { DEMO_FLAG_KEY, isDemoMode } from './supabaseClient.js'
import { seedDemoWorld, clearLocalWorld } from './localBackend.js'

export { isDemoMode }

// Enter "Try it without an account": seed the demo group, skip the first-run
// tour (it's about setting up YOUR account), set the flag, and do a full page
// load so supabaseClient.js re-evaluates and the whole app runs on the local
// backend. A full load - not a state change - is the point: the backend choice
// is made once at module load.
export function enterDemo() {
  seedDemoWorld()
  try {
    localStorage.setItem('betmates:onboarded:demo-you', '1')
    localStorage.setItem('betmates:gettingStartedDismissed', '1')
    localStorage.setItem('betmates:homeInviteDismissed', '1')
    // Land on the group with the leaderboard already open - the whole pitch in one screen.
    localStorage.setItem('betmates:groupExtrasExpanded', '1')
    localStorage.setItem(DEMO_FLAG_KEY, '1')
  } catch {
    /* storage blocked - demo can't run, the reload will land back on the sign-up page */
  }
  window.location.assign('/groups/demo-group')
}

// Leave demo mode and wipe its data. `toSignup` lands on the sign-up form so
// "Create free account" from the banner is one tap.
export function exitDemo() {
  clearLocalWorld()
  try {
    localStorage.removeItem(DEMO_FLAG_KEY)
    localStorage.removeItem('betmates:onboarded:demo-you')
  } catch {
    /* ignore */
  }
  window.location.assign('/')
}
