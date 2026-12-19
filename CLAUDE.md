# Slipmates

Social betting tracker. Groups of mates post bet slips, compare odds, and
settle scores on a leaderboard. **The app never places real bets** - it
tracks self-logged wagers and shows odds with outbound links to bookmakers.
That framing decides a lot of the design: "rebet" just logs the same
selections again, stakes are user-entered, and the leaderboard is
trust-based by design.

React 18 + Vite 6 SPA, Supabase for data/auth, Netlify Functions for
anything needing a secret. Installable PWA with Web Push.

## Commands

```bash
npm run dev       # vite on :5173 - API calls proxy to :8888 (see vite.config.js)
netlify dev       # :8888, runs vite AND the functions - needed for anything hitting /api
npm test          # node:test, no framework installed
npm run typecheck # tsc --noEmit over files opted into checking (see Conventions)
npm run build     # vite build + service worker
npm run preview   # serve dist/
```

`npm run dev` alone gives you the UI but every `/api/*` call fails - use
`netlify dev` when touching odds, results, photos, or push.

## Layout

```
src/api/        thin fetch wrappers over /api/* (one per data source)
src/lib/        non-React logic: dataStore, settlement, betEvaluation, push
src/components/ shared UI
src/pages/      one per route (all lazy-loaded - see App.jsx)
src/utils/      pure helpers: odds maths, each-way terms, stats, formatting
src/data/       mock fixtures used whenever an API key is unset
netlify/functions/  API proxies (keep keys server-side) + scheduled jobs
netlify/edge-functions/  join-preview.js: gives /join/CODE its own link preview for
                    chat-app crawlers only (logic in src/lib/joinPreview.js); real visitors untouched
supabase/schema.sql tables, RLS policies, the admin-flag trigger
```

## Things worth knowing before changing anything

**Every backend call goes through `src/lib/dataStore.js`.** It switches
between Supabase and `src/lib/localBackend.js` (a localStorage mock) on
whether `VITE_SUPABASE_*` is set, so the app is fully usable with no
backend at all. Add a data operation in *both* or the no-backend path
breaks silently.

**Settlement rules live in `src/lib/betEvaluation.js` and nowhere else.**
Two callers share them and must never disagree: `src/lib/settlement.js`
(runs when someone opens the Tracker), `netlify/functions/auto-settle.js`
(runs on a schedule with nobody signed in). That file is deliberately free of I/O so a Netlify Function can
import straight out of `src/lib`. It's the only code that decides what a
bet pays - `src/lib/betEvaluation.test.js` covers it, so run `npm test`
after touching it.

**Results come from `src/lib/settleEngine.js`, ESPN first.** Both settle paths call it. It asks ESPN's free,
keyless scoreboard (`netlify/functions/espn-results.js`, normalised in `src/lib/espnResults.js`) - which carries
corners, cards, goalscorers (with minutes) and how a UFC bout ended as well as the score - and only falls back to
The Odds API / SportsGameOdds for a leg ESPN couldn't place (and inside the Odds API's 3-day window), so the 500
free credits aren't spent on every football bet. The stat markets (corners, cards, scorers, halves, correct score,
fight method/distance/rounds) live in `betEvaluation.js` next to the score markets. They read `game.stats` /
`game.fight` and say `undetermined` when the data's missing or doesn't add up (goals must sum to the final score
before a "lost" is called), because a wrong automatic result is worse than a pending one. `SettleNudge` ("we
couldn't find this result") is the last resort and only shows 24-36h after the bet should have settled. ESPN is an
unofficial endpoint: it fails soft to "no games".

**Who may settle a bet.** A leaderboard is worthless if the person who benefits writes the result, so:
(1) `bet_posts.settled_by` is stamped by a trigger (`guard_bet_settlement`, schema.sql): `'auto'` when the service role settled it,
`'author'` when the poster did, `'legacy'` for rows from before it existed - never writable by a client. (2) A bet with a leg
picked from the game list (`selections[].eventId`) can only be settled by the system; the poster may only void it 72h after
kick-off. Typed-in bets can still be hand-marked and are stamped `'author'`. (3) Every board (group leaderboard, Winner of the
Week, Ranks, tipsters, public profile, Hall of Fame, join/discover track records) drops `'author'` results via
`src/utils/resultVerification.js` (`withoutHandMarked`); a group can opt in to include them. (4) A payout can't exceed
stake x the legs' odds. So the instant check on opening Tracker runs on the server (`netlify/functions/settle-mine.js`, service
role) not in the browser; `manual_entries` (private, never on a board) still settle client-side. The database rules are tested by
`supabase/tests/settle-provenance.test.sql` + `lock-started-bets.test.sql` on a scratch Postgres (see the headers). What can't
be verified is the stake and odds on a hand-logged bet - the Festive Cup is the fully server-verified board.

**Match detail for shots/fouls/assists/saves.** ESPN's `summary` feed (via `/api/espn-results?sport=football&detail=<ids>`) is
fetched only for bets whose market text needs it (`needsMatchDetail`), then `evaluateDetailMarket` in betEvaluation.js reads
team and per-player numbers. No detail, an ambiguous player name, or anything by half = `undetermined`, never a guess.

**Void legs re-price the bet.** A void leg in a winning multi goes to odds
1.00 and the accumulator is re-priced (`voidAdjustedReturn`), rather than
paying at the price it was struck at. Both settle paths apply it.

**`potential_return` is the payout, not a derived value.** It's written at
bet time and corrected on settlement (void legs, each-way places). P&L reads
it directly, so anything that settles a bet at a non-standard payout has to
write the corrected figure.

**Missing API keys degrade, they don't crash.** Each function falls back to
`src/data/mock*` or an empty list and sets an `x-data-source: mock` header.
Keep that contract - the app is meant to run with zero keys configured.

**Free API tiers are the constraint.** The Odds API is 500 req/month, which
is why `src/lib/apiCache.js` sits in front of every proxy. When its credits run out,
`odds.js` serves the last real list (up to 16 days, minus kicked-off games), then ESPN's free
upcoming games with ESPN's one-bookmaker (DraftKings, no link) prices (`src/lib/espnFixtures.js`,
`x-data-source: espn`), and only then sample data. The Festive Cup rejects `espn`/`mock` lists: it needs the UK feed's prices. Don't add a
client-side poll without checking what it costs per user per day.

**RLS is the only access control.** The Supabase anon key ships in the
client bundle by design. Anything not enforced by a policy in
`supabase/schema.sql` is not enforced. Editing that file does nothing until
it's applied to the live database.

**`profiles.is_admin` is trigger-protected.** RLS is row-level and can't
stop one column being written, so a trigger pins `is_admin` for any request
arriving as `anon`/`authenticated`. Grant admin with the service-role key or
direct SQL.

## Current status and working style

`docs/HANDOVER.md` records what's live, the decisions made (including what NOT to do on TikTok/X), the owner's working rules
("nothing goes live without 'ship it'") and the open to-do list. Read it at the start of a session.

## More than one person or Claude working here

If you are not the owner's own session (for example a collaborator's Claude working from a fork), read
`docs/COLLABORATION.md` first. Short version: never push to `master` (the owner merging is what deploys the
live site), work on your own branch, keep pull requests small, run `npm test` / `npx eslint .` /
`npm run typecheck` / `npm run build`, and ask first before touching settlement, `supabase/schema.sql`, `netlify/`
or `.claude/settings.json`. You have no access to the live database or keys and shouldn't try to get any.

## Parked features (on purpose - don't "fix" these)

Slipmates is a social leaderboard + bet-sharing page. These are hidden/off by
default and restorable with one switch each (see `src/lib/features.js`,
`src/lib/aiKillSwitch.js`, `ROADMAP.md`):

- **AI coach (CoachGPT)** - removed entirely. No feature may call a paid LLM
  except Sage, and only when `AI_ENABLED=true`.
- **Extras** (Achievements, Hall of Fame links, Explore News + Fantasy tabs) -
  `VITE_SHOW_EXTRAS=true`.
- **Monetisation** (Slipmates Plus, paid groups) - `VITE_MONETISATION_ENABLED=true`.
  While off, every Plus analytics feature is unlocked for everyone (`hasPlus`).
- **Agent fleet** (Coco/Sage/Bea Discord/X crons) - `AGENTS_ENABLED=true`.

## Scheduled functions

Netlify cron, configured per-file via `export const config = { schedule }`:

> **Cost note:** `auto-settle` now runs **every 3 hours** (the core loop needs it; it only checks bets whose games should be over - `settleWindow.js`).
> The other four functions the table below lists as
> `*/30 * * * *` (alert-checks, streak-reminders,
> team-news-alerts, odds-snapshot) are currently dialled down
> to **once daily** to cut Netlify usage credits while there are no real
> users — every one of them has essentially nothing to do without users, and
> test bets still settle via `settlement.js` on Tracker load. Each file's
> `config` block carries the restore instruction; **bump them back to
> `*/30` (or `*/15` for alert-checks if kickoff-reminder timing needs it) at
> launch.** streak-reminders is pinned to `0 19 * * *` so its 19:00-UTC daily
> nudge still fires. The table below shows the intended (at-launch) cadence.

| Function | Schedule | Does |
|---|---|---|
| `auto-settle.js` | `0 */3 * * *` | settles open bets, pushes "bet settled" |
| `alert-checks.js` | `*/30 * * * *` | pre-kickoff push, odds alerts, results for followed teams/players, spend-limit buddy alerts, Slipmates Plus trial-ending reminder, paid-group renewal reminder (merged - see file header; dropped from `*/15` to `*/30` to cut credit usage pre-launch) |
| `weekly-recap.js` | `0 20 * * 0` | Sunday 20:00 recap push |
| `weekly-leaderboard-email.js` | `0 9 * * 1` | Monday 09:00 emails each opted-in member their groups' past-7-days leaderboard via Resend; opt-in `notification_prefs.weeklyLeaderboardEmail`, no-ops without `RESEND_API_KEY`/`DIGEST_FROM_EMAIL` |
| `streak-reminders.js` | `*/30 * * * *` | push on a new 3/5/10 win-streak milestone; also nudges (once daily, 19:00 UTC) when the daily log-in streak is about to lapse |
| `team-news-alerts.js` | `*/30 * * * *` | push when a followed team/player appears in a news headline |
| `odds-snapshot.js` | `*/30 * * * *` | snapshots prices for open-bet legs (CLV) and followed fixtures (sharp-money); also posts Nova's biggest sharp-money move to Discord (`src/lib/marketSteam.js`) |
| `social-propose.js` | `0 9 * * *` | Coco drafts one promo post, posts it to Discord with Approve/Reject buttons; approve publishes to X (no-ops without `DISCORD_BOT_TOKEN`/`DISCORD_CHANNEL_ID` - see `docs/social-agent-setup.md`) |
| `sage-propose.js` | `0 8 * * *` | Sage - the single research/ideas agent - proposes one fact-checked idea grounded in BOTH the web (Claude + `web_search`) AND the site (real usage/feedback/gaps gathered from the DB, see `gatherSiteContext`), posts it to Discord with Approve/Reject buttons; approve optionally opens a GitHub issue (no-ops without the Anthropic key + Discord bot - see `docs/sage-agent-setup.md`) |
| `community-pulse.js` | `0 10 * * *` | Bea posts a Discord line when a group crosses a member-count milestone (`src/lib/communityMilestone.js`); dedupe watermark `groups.last_member_milestone` (no-ops without `DISCORD_WEBHOOK_URL`) |
| `season-rollover.js` | `0 0 1 * *` | archives last month's #1-by-profit into `season_results`, per group and globally |
| `odds-ingest.js` | `0 2,14 * * *` | fetches the football bulk list and writes it to `odds_cache` so `odds.js` serves users from our own DB, not per-user live calls (12h keeps football+UFC under the 500/mo free tier - see file header) |
| `ufc-ingest.js` | `0 2,14 * * *` | same, for the UFC/MMA list (`ufc.js`) |
| `sport-ingest.js` | `0 */12 * * *` | same, per generic sport (`sport.js`); `ODDS_INGEST_SPORTS` allowlists which - NOT free-tier-safe with all nine on, see file header |

The three `*-ingest.js` crons are the only paid-per-run scheduled functions
(they spend Odds API credits), so they ship **dormant behind an explicit
`ODDS_INGEST_ENABLED` env flag**: each returns `{ ingested: 0, reason: 'ingest
disabled' }` and touches no provider unless `ODDS_INGEST_ENABLED === 'true'`.
Turn the odds-cache system on deliberately: apply the `odds_cache` block from
`supabase/schema.sql`, set `ODDS_INGEST_ENABLED=true`, and scope
`ODDS_INGEST_SPORTS` to stay inside the free tier. With the flag unset (the
default), the odds proxies keep serving live/mock exactly as before - so
merging this changes nothing until you opt in.

`alert-checks.js` (and every other scheduled function above) runs with
nobody signed in, so it uses `SUPABASE_SERVICE_ROLE_KEY` and bypasses RLS -
the only place that's true.

`alert-checks.js` used to be three separate `*/15 * * * *` functions
(kickoff reminders, odds alerts, followed-fixture results) - merged into
one to cut Netlify usage-credit consumption from three cron invocations
every 15 minutes down to one, same frequency and behavior either way.

## Conventions

- Plain JS/JSX source (no `.ts`/`.tsx`), ESM everywhere (`"type": "module"`).
  TypeScript is present as a dev-only checking tool, not a source language -
  `tsconfig.json` has `checkJs` off by default, so a file is only
  type-checked if it opts in with a `// @ts-check` comment at the top. Only
  add that pragma to a file once it's actually clean; the settlement path
  (`betEvaluation.js`, `settlement.js`, `eachWay.js`) and both halves of
  the data layer (`dataStore.js`, `localBackend.js`) are opted in today -
  the latter reuses the former's typedefs via `@typedef {import(...)}`
  rather than redeclaring them, since local mode's records use the same
  camelCase shape the UI expects. Run `npm run typecheck` before adding the pragma
  elsewhere - most untyped JS throws inference noise (arithmetic on
  loosely-typed values, component prop shapes) that isn't a real bug, so
  opting in file-by-file keeps the tool actually green rather than
  permanently red. `netlify/functions/` runs under a second, sibling
  `netlify/functions/tsconfig.json` (Node globals via `@types/node`, no DOM
  lib) rather than the root config, since it's a different runtime context
  from `src/` - `npm run typecheck` runs both. `auto-settle.js` and
  `alert-checks.js` are opted in today, both typed against the raw
  snake_case Postgrest rows they actually select (`SettleRow`,
  `DueBetRow`/`OddsAlertRow`/etc.), not `dataStore.js`'s camelCase
  `BetPost`/`ManualEntry` - and both keep the `supabase` client itself typed
  as `any`, since the real `SupabaseClient` generic (no `Database` type
  configured) makes `.update()` resolve to `never` on a non-literal table
  name.
- No CSS framework - one hand-written `src/style.css`, CSS custom properties
  for theming, `@media (prefers-color-scheme)` plus a stored override.
- No state library. Context for cross-cutting state (auth, bet slip, toasts,
  odds format), local state otherwise.
- Comments explain *why*, not what - and the existing ones carry real
  decisions and API quirks. Match that density; don't strip them.
- Money is rounded to 2dp at the point it's stored, not at display time.
