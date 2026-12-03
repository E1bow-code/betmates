# BetMates roadmap

**Product direction:** a social page for friends - per-sport leaderboards
(football, UFC, boxing, ...) for who's the best bettor, and one-tap bet sharing.
Not a sports-knowledge/advice app, so no AI coach.

Put your name next to an item to claim it (see "Working as a pair" in
[CONTRIBUTING.md](CONTRIBUTING.md)). Order = suggested priority. Items inside a
phase are independent unless noted.

## Phase 0 - Team setup  *(do first, ~1 session)*
- [x] "How we work" guide (CONTRIBUTING.md, "Working as a pair")
- [ ] Protect `master` (PRs only, no force-push/delete)
- [ ] Add friend as GitHub collaborator (needs their GitHub username)
- [ ] Friend runs it locally (`npm install && npm run dev`) to confirm setup

## Phase 1 - Cut the scope  *(biggest win for focus, cost and bugs)*
Goal: ship a small, sharp casual-friends product; park the rest.
- [ ] Decide the core loop: **create group -> log a bet -> settle -> leaderboard**
- [x] Trim menu to the core; Achievements, Hall of Fame links, News and Fantasy tabs parked behind `VITE_SHOW_EXTRAS` (`src/lib/features.js`)
- [ ] Park monetisation (BetMates Plus, paid groups, affiliate-heavy surfaces)
- [x] AI coach (CoachGPT, bet reviews, coach takes, value-alert pushes, coach crons) fully REMOVED; only Sage (optional, off by default) can still call a paid model, and only if `AI_ENABLED=true` (`src/lib/aiKillSwitch.js`)
- [ ] Park the AI-agent fleet (Coco/Sage/Bea/Nova crons + Discord)
- [ ] Make parked features flag-off, not deleted, so they're easy to restore
- [ ] Fix cold start: a new user with an empty group should see something useful
- [ ] One onboarding path instead of three (FirstRunWizard / Checklist / Nudge)

## Phase 1b - The new core  *(what the product is actually about)*
- [x] Per-sport leaderboards inside each group (football / UFC / boxing ... chips on the profit board)
- [x] Global per-sport "best bettor" boards (Leaderboards page: profit board + Tipsters, filterable by sport)
- [x] One-tap "Share" button on every bet (group feed + Tracker): win card for winners, slip otherwise, with a join/referral link attached
- [ ] Sport filter chips on the group leaderboard and feed

## Phase 2 - Sign-up friction  *(friend's feedback item 5)*
- [x] "Try it without an account" demo mode (seeded local backend, banner, one-tap "Create free account")
- [ ] Prompt to create an account when they try to save / invite mates
- [ ] "Continue with Google" (needs Supabase Google provider + Google OAuth
      client - **owner action**, free)
- [ ] Measure: sign-ups per landing visit (simple counter, no heavy analytics)

## Phase 3 - Launch readiness  *(free-tier safe)*
- [ ] Restore scheduled-function cadence only for the functions the core needs
- [ ] Keep odds ingest OFF until there are real users (Odds API 500/mo cap)
- [ ] Custom domain (optional; `betmates-app.netlify.app` works free)
- [ ] Invite 5-10 real friends; collect feedback; iterate

## Done
- [x] Redeployed free on Netlify (`betmates-app`), real Supabase wired
- [x] Landing copy fixes, 18+ gate, privacy link, sample leaderboard preview
