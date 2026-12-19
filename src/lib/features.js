// Product feature flags. Slipmates is a social leaderboard + bet-sharing page,
// so the "extras" below are PARKED (hidden from menus/tabs, routes and code
// intact) rather than deleted - set VITE_SHOW_EXTRAS=true at build time to
// bring them all back. Deliberately one switch, not one per feature, so there
// is a single place to decide the app's scope.
//   parked: Achievements, Hall of Fame links, Explore's Fantasy tab (news strip now has its own switch, below)
export const SHOW_EXTRAS = import.meta.env?.VITE_SHOW_EXTRAS === 'true'

// The sport-news strip (BBC/Sky RSS headlines, no key, ~1 cached request per
// 10 min per open tab) is back ON by default and has its own switch so it no
// longer rides on the Extras bundle. Set VITE_SHOW_NEWS=false to hide it again.
export const SHOW_NEWS = import.meta.env?.VITE_SHOW_NEWS !== 'false'

// Monetisation (Slipmates Plus subscription, paid groups) is PARKED: there are
// no paying users and no Stripe on the free deployment, so a paywall in a
// free friends app is just friction. While off, every Plus analytics feature
// is simply unlocked for everyone (hasPlus) and the upsell / paid-group UI is
// hidden. Set VITE_MONETISATION_ENABLED=true at build time to bring it back.
export const MONETISATION_ENABLED = import.meta.env?.VITE_MONETISATION_ENABLED === 'true'

// True when this user should see the Plus analytics layer: everyone while
// monetisation is parked, otherwise only actual subscribers.
export function hasPlus(user) {
  return !MONETISATION_ENABLED || Boolean(user?.isPremium)
}

// Stranger-facing surfaces are PARKED for the friends-only launch: the public "Everyone's picks" feed
// on Home (+ the record-a-tip video button), Explore's Tipsters and Bookmakers tabs, Discover groups,
// and the "follow a mate" onboarding step. A friends' leaderboard doesn't need them, an empty public
// feed looks dead, and tipster-style content is treated as advertising by the ASA. UI only - the
// database still allows reading public posts (see supabase/schema.sql). Build with
// VITE_SHOW_PUBLIC=true to bring them all back.
export const SHOW_PUBLIC = import.meta.env?.VITE_SHOW_PUBLIC === 'true'

// "Continue with Google" needs the Google provider enabled in Supabase first
// (docs/google-sign-in.md) - until then the button would just show an error, so
// it stays hidden. Build with VITE_GOOGLE_SIGNIN=true once that's done.
export const GOOGLE_SIGNIN_ENABLED = import.meta.env?.VITE_GOOGLE_SIGNIN === 'true'
