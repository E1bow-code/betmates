// Product feature flags. BetMates is a social leaderboard + bet-sharing page;
// the AI coach (CoachGPT, per-bet reviews, "Coach take" blurbs) pulled it
// toward being a sports-knowledge app AND costs real model credits, so it ships
// OFF. Flip it back with VITE_COACH_ENABLED=true at build time (UI) - the
// server side has its own independent switch, see aiKillSwitch.js.
export const COACH_ENABLED = import.meta.env?.VITE_COACH_ENABLED === 'true'
