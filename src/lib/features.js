// Product feature flags. Slipmates is a social leaderboard + bet-sharing page,
// so the "extras" below are PARKED (hidden from menus/tabs, routes and code
// intact) rather than deleted - set VITE_SHOW_EXTRAS=true at build time to
// bring them all back. Deliberately one switch, not one per feature, so there
// is a single place to decide the app's scope.
//   parked: Achievements, Hall of Fame links, Explore's News + Fantasy tabs
export const SHOW_EXTRAS = import.meta.env?.VITE_SHOW_EXTRAS === 'true'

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

// "Continue with Google" needs the Google provider enabled in Supabase first
// (docs/google-sign-in.md) - until then the button would just show an error, so
// it stays hidden. Build with VITE_GOOGLE_SIGNIN=true once that's done.
export const GOOGLE_SIGNIN_ENABLED = import.meta.env?.VITE_GOOGLE_SIGNIN === 'true'
