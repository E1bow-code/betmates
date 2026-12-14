# Handover - where Slipmates stands (written 14 Dec 2026)

For a fresh Claude session: read `CLAUDE.md` first (how the code works), then this (what's happened and what's next).
A new session has no memory of earlier conversations; this file and the git history are the memory.

## How to work with the owner

- The owner is mostly on a phone. Keep replies short, plain-English, tap-friendly; no jargon.
- **Nothing goes live unless the owner says "ship it"** (then push `HEAD:master`; Netlify deploys; confirm via the Netlify deploys API).
  Never create pull requests unless asked. Working branch is fine to push to.
- Commit messages end with the attribution trailers the session gives. Never commit secrets or personal details; the repo is public.
- Never post publicly (X, TikTok, Instagram), send messages, or spend paid credits (Revid) without the owner's OK.
- Stop only background programs you started (by pid/pattern). Don't give anyone else admin access or keys.
- After a change: run `npm test`, `npx eslint .`, `npm run typecheck`, `npm run build`, and look at it in a phone-sized browser (Playwright) before saying it works.

## Live (shipped to master)

Group leaderboards with a gold crown for the leader; profile "Titles" (monthly champion, Cup champion); winner of the week; head-to-head;
reactions (Defo / Maybe / No chance / Funny / Ouch) and the popular-bet flame; group logos; scanner with review card; automatic settlement
(ESPN first, see CLAUDE.md); tipster/creator kit and referral links (`/kit`, `signup_source` column is applied); "Suggest a change" box
(Account) with an admin inbox at `/admin/suggestions`; finished games are hidden from every pick list; game picker (search + day filter)
in both the post sheet and "Log a bet" (`src/components/GamePicker.jsx`); bet-slip bar has a clear (x) and sits above the + button;
Festive Cup (below); collaboration rules for a second person (`docs/COLLABORATION.md`, `docs/SETUP-FOR-RYAN.md`).

## The Festive Cup (`/cup`, 26 Dec - 1 Jan 2027, football match result only)

A public, free leaderboard that only counts picks the SERVER has checked. Design lives in the header comment of `src/lib/cup.js`:
the server re-derives fixture, kickoff and price from the odds feed, stores the feed price at a flat 1-unit stake, stamps the DB clock,
and results settle automatically. Typed odds/stake/time gain nothing; a made-up pick scores what the same pick made honestly would.
- Write path: client -> `POST /api/cup-enter` (`netlify/functions/cup-enter.js`) -> `cup_entries` (no client write policy, RLS).
- Settle: `netlify/functions/cup-settle.js` (every 3h, only runs from the day before the cup until 4 days after) via the shared settle engine.
- Joining is a per-device flag (`dataStore.hasJoinedCup`); joining also offers existing open football bets.
- Verified: settlement dry-run on 6 real finished games (6/6 right); team-name matching on the real Boxing Day fixtures (11/11 typed variants);
  one real live pick recorded (Spurs v Bournemouth @ 2.20).
- Known limits: 1X2 only; one account can't prove it is one person (multi-account cover is capped, not closed); the feed only lists
  fixtures bookmakers have priced, so more Boxing Day games appear as the date nears.

## Growth / marketing (decisions made)

- **TikTok removed the first video** (automated "Community Guidelines" strike: gambling content is not allowed in organic posts). One warning
  on the account; the next violation is a strike. Do NOT post betting-related content there. Don't word around the check.
- **X (Twitter)** is the main channel: unpaid posts only, always "18+ BeGambleAware.org" in the caption, no promises of winnings, no paid
  partnerships or promoted posts. Verify X's own gambling rules page before anything riskier.
- Videos are made with the owner's Revid account (faceless kinetic-typography, navy + gold, logo only on the end card, 18+ line). Real app
  clips can be recorded with Playwright on a demo group (fake names).
- A collaborator (Ryan) does tipster outreach and has forked the repo (his GitHub handle is on the fork). He works via a fork + pull requests only.
- Google Play plan and risks: `docs/play-store-listing.md` (not started; needs the owner's developer account).

## Open items / next

1. Real users: nobody new has joined since 10 Dec (10 users total, mostly test). Priority is getting real friends into a group before Boxing Day.
2. Watch for Ryan's first pull request; review it, tell the owner in plain words what it changes, and let the owner merge.
3. On **25 Dec 2026**: ask whether to move `alert-checks`, `team-news-alerts`, `odds-snapshot`, `streak-reminders` from once-daily back to
   `*/30` (keep streak-reminders' 19:00 UTC nudge), check outreach, and read `error_logs`. (CLAUDE.md "Scheduled functions" has the detail.)
4. After the Cup ends, announce the winner (a share card would be a nice small build).
5. Possible builds: screenshots in "Suggest a change"; Cup winner share card; extend the Cup beyond 1X2.

## Where things are

- Supabase project ref `jhhbhaonlvnmwkwwalbp`; Netlify site id `5b166133-d4c6-4edb-a92a-1a36d73be075` (site https://slipmates.co.uk).
  Deploy check: poll `https://api.netlify.com/api/v1/sites/<id>/deploys?per_page=1` with the proxy-injected Bearer token.
- The sandbox cannot reach slipmates.co.uk; ESPN's scoreboard is reachable. Supabase MCP tools can read/write the live DB.
- Permission allow-rules for the routine Supabase/Netlify tools are in `.claude/settings.json` (read at session start).
