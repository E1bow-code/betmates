// Product feature flags. BetMates is a social leaderboard + bet-sharing page,
// so the "extras" below are PARKED (hidden from menus/tabs, routes and code
// intact) rather than deleted - set VITE_SHOW_EXTRAS=true at build time to
// bring them all back. Deliberately one switch, not one per feature, so there
// is a single place to decide the app's scope.
//   parked: Achievements, Hall of Fame links, Explore's News + Fantasy tabs
export const SHOW_EXTRAS = import.meta.env?.VITE_SHOW_EXTRAS === 'true'
