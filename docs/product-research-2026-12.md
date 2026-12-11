# Slipmates - product research & recommendations (9 Dec 2026)

What friend groups actually enjoy and hate about betting together, what the
competition does, what our own app already gets right, and what to change, add
and remove. Written for the owner (and anyone picking up the repo).

## 0. TL;DR

**Headline finding (first-hand, tested in a browser): the core loop was broken for
the main use case.** A bet you placed at a bookmaker and scanned or typed into
"Log a bet" only ever went to your *private* Tracker. Group feeds and group
leaderboards only count bets posted from the **Odds-tab bet slip**, which needs
you to pick the selection from our own odds board. So friends who scanned their
real slips never appeared on the leaderboard. **Fixed and tested on a side branch,
`claude/log-to-group` (commits 741c219 + 0fe2fc2) - not shipped.** The form now has a
"Share with" control (defaults to your last-used or only group; "Just me" is one
tap away; optional private stake), works for single bets, accumulators and
scanned My Bets lists, and lands you in the group. A two-friend walkthrough
(organiser creates a group and logs a bet; a friend taps the invite link, signs up,
joins, sees it, logs their own; winner of the week appears) passes end to end. It
also caught a second bug, fixed in 0fe2fc2: posting from the + sheet while already
viewing that group left the feed stale until a manual refresh.

**Built and tested on that side branch (`claude/log-to-group`, head ffef3df), as
separate commits you can keep or drop - nothing here is on master:**
1. "Log a bet" can post to a group (the headline fix) + feed refresh fix.
2. Group page: leaderboard section open by default.
3. Empty group: "Log the first slip" opens the log form (not the Odds tab).
4. Landing page leads with "Who's the best bettor in your group?".
5. Home: "Your mates' latest" bets across your groups (no stakes shown).
6. Two more core-loop bugs found and fixed while testing per-sport leaderboards end to
   end: the real Leaderboard was collapsed for everyone but demo mode (two taps to see
   it), and marking a bet won/lost didn't refresh the group's leaderboard/recap/winner
   card until you reloaded. Also fixed: streak pushes marking unreachable users as
   notified, and void-only members showing on boards.
7. **An independent code review of all of the above found 9 issues; 7 are fixed and
   re-tested, 2 are documented limitations.** Fixed: the log form no longer defaults
   to an arbitrary group (private unless opened from a specific group, remembered
   choice, or your only group); an empty group's "Log the first slip" pre-selects
   that group; the group recap no longer leaks hidden stakes (pre-existing); Home
   priced ordinary multis wrongly; hidden-stake multis showed no odds; saving
   several bets sent one push each and could duplicate on retry; the SQL lock could
   be dodged by editing `created_at` or moving the bet out of its group. **Known
   limitations (not fixed):** (a) a group *creator* can still wipe a started losing
   bet by deleting their own group (cascade deletes are deliberately exempt);
   (b) total-odds multis store the total on leg 1 and 1.00 on the rest, so "Copy
   Bet" text prints "@ 1.00" for later legs and a void on a non-first leg doesn't
   re-price (pre-existing behaviour for manual accumulators).
8. Database lock so a bet can't be deleted, restaked or have its stake hidden after
   kick-off (SQL for you to apply by hand; tested - 24 checks on real Postgres; see section 6).
All 580 tests, the linter and the type-check pass, and a two-friend flow (create group -> log -> friend taps invite
-> signs up -> joins -> logs -> winner of the week; Home shows mates' bets) passes in
a browser. To ship: merge that branch to master (one publish).

**Then "build what was recommended" - built on top of that, on branch
`claude/build-recommendations` (615 tests, lint, type-check and build pass; each
item browser-tested; nothing is on master):**
- Quick wins: removed the daily "log a bet to keep your streak" push (only win-streak
  milestones remain); composer reads "Log a bet you've placed…"; no "Log again" on lost
  bets; pick'em week boundary fixed to UTC; WhatsApp button beside "Share invite";
  "logged before kickoff" cue on bet cards.
- ROI leaderboard tab (needs 3+ decided bets, so one lucky 20/1 can't top it).
- Strangers-facing surfaces parked behind `VITE_SHOW_PUBLIC` (public feed, tipster/
  bookmaker boards, "Find a group", follow-a-mate step) - off by default, one switch to restore.
- Push prompt at the right moment (after your first bet / joining a group); iPhone in a
  browser tab gets Add-to-Home-Screen steps instead of a dead button; stale-subscription
  self-heal on app open.
- Personalised invite landing: someone tapping a join link sees "Sam invited you to
  <group>" before the sign-up form.
- Pause notifications (24 hours / 7 days / resume) honoured by every push sender.
- Organiser tools: who's logged this week / who's gone quiet, plus a one-tap WhatsApp
  nudge (deliberately no push-nudge endpoint - abusable without a rate-limit table).
- Admin: group-health numbers (activated / active now / still going after 3 weeks) and
  paging past the 1000-row API cap.
- Weekly recap: "Longest odds landed" side award.
- Android share sheet: share a bookmaker screenshot straight to Slipmates and it opens
  the slip scanner (installed app on Android/Chrome; iOS has no equivalent).
- Free bets: tick "free bet" when logging; a loss costs £0 and the stake doesn't count
  as staked (P&L, ROI, charts, recaps, spend limit, Hall of Fame all go through one
  helper, `src/utils/betMoney.js`). Stored on the bet's first selection, so no database
  change to run.

- Year in bets: a shareable "2026 in bets" card, offered on Home in December and January.
- Themed contests: a drop-down in a group's Tournaments section starts a fixed-date contest -
  Festive football (26 Dec - 1 Jan), Six Nations 2027 (5 Feb - 13 Mar), Cheltenham Festival (16 - 19 Mar),
  Grand National (8 - 10 Apr), Premier League final day (30 May). Offered in the three weeks before each.
- Bet365 / Paddy Power slips: bet builders, long accumulators over several screenshots, the Bet365
  "N Fold" card; paste a bet link (kept on the bet, "Open bet link" for mates); Android share sheet
  and clipboard paste. Leaderboards by sport (Ranks tab, public opt-in), fewer buttons on busy screens.

**Not built (needs your input or more time):** 
optional forfeit text on the weekly contest; extra slip layouts (needs real screenshots of
other bookmakers' slips); a stronger "scanned vs typed" provenance badge;
streak-reminders' 1000-row truncation.
**Still on you:** the SQL block for the kickoff lock; Google redirect URI fix.

### Key takeaways

1. **The real competitor is the WhatsApp group**, not another app. Friend betting
   already lives in group chats (Sporting Life, SBC News, Gambling Commission
   research). Slipmates has to be *where the group chat's best moments get kept
   score*, with less effort than a screenshot-and-notes-app.
2. **People bet together mainly for the social side**, not the money (Gambling
   Commission, Dec 2025). So lead with banter, rivalry and shared moments
   (winner of the week, bad beats, near-misses), not P&L charts.
3. **The biggest risk is logging fatigue and one tired organiser**, not
   features. A leaderboard is only as honest as the laziest logger, and the
   people losing quietly stop logging. Everything should reduce logging effort
   or give a reason to log.
4. **Our unfair advantage**: free, bookmaker-neutral, no deposit/KYC, no money
   held. Stakemate (the UK social competitor) is a single-bookmaker product.
5. **Safer-gambling is a strength to lean into**, and we already have more than
   most (limits, reality checks, server-enforced self-exclusion, help links).
   But two things work against it and should go: **streak nudges that say
   "log a bet to keep it going"** and **profit-only rankings** that reward big
   stakes.
6. **Real bugs found in our own code** (section 5) - two of them undermine
   leaderboard honesty (a bet can be deleted or restaked after the result is
   known) and one silently drops win-streak notifications.
7. **Don't build money features** (IOU ledger, pots, paid sweepstakes). They
   risk crossing into regulated betting-intermediary / lottery territory.
8. **Before building more, run a no-code weekend test** with the real mates
   (section 8). If they won't do it in WhatsApp where it's easy, an app won't fix it.
9. **Do first (small)**: kill streak nudges, WhatsApp-first sharing, hide the
   public/stranger surfaces, fix the trust bugs, ask for push at a sensible moment.
10. **One event competition**, not a template system: a Boxing Day **pick'em**
    can be run today with no build (members post stakeless predictions via
    + -> "Post a prediction"; the group's "Pick'em this week" board scores wins
    and losses). Note the group's "Predictor" tab is a different thing - it predicts
    a league's final table.

## 1. How this was done, and how far to trust it

- Nine research agents ran web searches in two waves (friend-group behaviour;
  competitors and reviews; retention mechanics; UK regulation/store policy;
  bettor wishlist; first-person voices; Stakemate/UK operators; competition
  formats; safer-gambling design). A code-audit agent checked each idea against
  this repo, and a devil's-advocate agent attacked the plan.
- **Limits you must know about:**
  - The sandbox could not open most websites (Reddit, app stores, Trustpilot,
    regulators). Agents worked from **search-result summaries only** and read
    almost no pages in full.
  - A shared per-session search budget ran out during the second wave, so
    several second-wave topics got only 8-17 searches instead of 30+.
  - **We found no verified first-person quotes** from real friend groups. What
    we have is regulator research, vendor/affiliate material, analogies (fantasy
    sports, Wordle, Strava, Duolingo) and our own reasoning. Treat claims as
    medium-to-low confidence unless marked otherwise.
  - Anything about licensing of named companies (e.g. Stakemate) is a single
    search-result observation and **unverified** - do not repeat it publicly.
- The strongest evidence we will get is from your own friends. Section 8 is how.

## 2. What the evidence says (with confidence)

| # | Finding | Source | Confidence |
|---|---|---|---|
| 1 | For young men, betting together is mainly social - "comparing outcomes, reacting collectively builds a sense of connection"; for occasional gamblers connection often outweighs winning. Staying social keeps it "light-hearted and contained"; a drift to betting *alone*, often after losing streaks, is flagged as an early-warning sign. | Gambling Commission / Humankind, qualitative study of 14-25s, fieldwork Jul-Sep 2025, published Dec 2025 | Medium-high (small qualitative sample, no prevalence data) |
| 2 | Peer pressure and one-upmanship are real risks, more among young men; 39% of 11-24s said friends doing it influenced them. | Gambling Commission (2024); GambleAware/YouGov Dec 2025 (n=3,260) | Medium |
| 3 | Operators are productising the group chat: Stakemate (group bets, chat, copy bets, £5 free-bet-per-friend referral), Sky Bet Group Betting (2018, each friend adds a leg), bet365 share links (open in the app). | Oddschecker (affiliate), SBC News, OLBG | Medium that features exist; low on adoption |
| 4 | Sweepstakes are mainstream: 14% of Britons joined a World Cup sweepstake in 2018; Grand National draws ~a fifth of Britons and many women ("one-bet-a-year"). Organiser chasing payments is the recurring pain. | YouGov 2018 / 2023-24; Sporting Life; Collctiv | Medium |
| 5 | Competitor complaints: Pikkit - sync failures, price, ads; Superbru - ads, no messaging inside pools; Juice Reel - P&L ignores free/promo bets. Praise: friend leaderboards, private leagues "with your mates", commissioner control (Kicktipp), group chat (Sleeper, Stakemate). | App-store/aggregator text via search | Medium-low (snippets) |
| 6 | Retention in group apps comes from a weekly cadence, low-friction entry, and a reason to return between notifications; manual logging is a well-documented abandonment driver; commissioners find the admin thankless. | Analogies: Sleeper, Duolingo, Wordle, BeReal, food-journaling research | Medium-low (mostly analogy; company claims) |
| 7 | Streaks help engagement but breaking one makes users likelier to quit; the Gambling Commission warns against importing habit-forming tech techniques; the FCA linked leaderboards/push/confetti in *trading* apps to more frequent, riskier trading. | Decision Lab / INSEAD; GC "habit-forming apps"; FCA research | Medium (adjacent domains) |
| 8 | A free, no-money, bookmaker-neutral UK tracker with friends is an under-served niche; real-money social apps carry heavy regulatory/trust risk (BetBull closed 2022; Slips P2P ~1.5/5 on Trustpilot; pick'em products hit by state bans). | Legal Sports Report, Trustpilot via search | Medium |

## 3. What gamblers enjoy between friends / what they don't

**Enjoy** (evidence-backed unless marked inference): bragging rights and
banter; sharing a big win or a brutal bad beat; shared accas ("everyone adds a
leg"); rivalries over a week or a season; being part of the group's story;
big-event moments (Grand National, Cheltenham, Six Nations, Boxing Day, World
Cup); a simple scoreboard people check unprompted *(inference)*.

**Dislike / what kills groups:**
- Admin chores - the organiser tires first *(strong analogy evidence)*.
- Logging effort with no payoff; losers quietly stop logging, hollowing out the table *(inference, widely consistent)*.
- Lying, editing slips, only posting winners *(known tipster-culture problem; no friend-group data)*.
- One dominant player making it pointless; bottom-ranked people feeling shamed.
- Arguments over money owed (AOL/Bored Panda stories; Zelle/Scripps survey on group expenses).
- Notification spam, ads, paywalls, bugs, sync failures (competitor reviews).
- Pressure to bet more than you want (one-upmanship, FOMO).

## 4. Competitive landscape (short)

| App | Core loop | Money | Loved | Hated |
|---|---|---|---|---|
| Pikkit (US) | Auto-sync 30+ books, friends, leaderboards | Freemium; Pro ~$30-40/mo | Hands-off sync, friends | Sync failures, price, ads |
| Stakemate (UK) | Real-money group bets, chat, copy bets | Bookmaker margin, referral free bets | Group betting is fun | Little independent criticism; single-bookmaker |
| Sky Bet Group Betting | Friends each add a leg to one acca | Bookmaker | Simple | Winnings not split; Sky-only |
| Superbru / Kicktipp | Free prediction leagues with friends | Ads / premium | Private leagues, commissioner control | Ads, no chat, bugs |
| Sleeper / Splash | Chat-centric fantasy/pick'em, survivor pools | Contest rake | Chat, ease | Bugs, big-contest pushes |
| Premier League Last Fan Standing | Free survivor game | Sponsor | Proven format | n/a |

**Where a neutral tracker wins:** cross-bookmaker slips (mates use different
books), free/no-KYC, no money held, UK football/UFC/boxing/racing focus, a
trust-and-banter product with no incentive to stake more.
**Where it cannot win:** real-money group bets, odds boosts, prize jackpots,
free-bet referral budgets, one-tap place-the-bet.

## 5a. First-hand walkthrough of a new friend's first session (phone-sized, tested)

1. **Tapping an invite link while logged out shows the generic homepage** - "Odds
   are, you talk a big game. Slipmates compares odds across the major UK
   bookmakers..." - with no mention of who invited you or which group. The invite
   code *is* remembered through sign-up (it lands on the join page after), so
   the plumbing works; the first impression doesn't. The WhatsApp preview now
   says "Join *Sunday League* on Slipmates" but the page you land on doesn't
   continue that thought. **Fix (M):** show "You're invited to *Sunday League* - 5
   mates are in" above sign-up. No database migration needed: extend the
   existing `join-preview` edge function to hand the group name/size to the page
   for everyone, not just crawlers.
2. **Landing copy is off-message.** The headline and first paragraph still lead
   with *odds comparison*; the product (and the link preview) is "Who's the best
   bettor in your group?". Lead with the friends/leaderboard promise; odds
   comparison is a supporting feature.
3. **The leaderboard needed two taps to see**: collapsed behind "Recap, leaderboard
   & more", and then collapsed again inside (it was only open by default in demo
   mode, which hid the problem). **Fixed on the side branch** (both open by default).
4. **An empty group's "Log the first slip" button went to the Odds tab**, not to
   the log-a-bet form. **Fixed on the side branch** (opens the log form with that
   group pre-selected).
5. **Home shows an empty public feed, not your mates' activity.** After Sam joins
   and both friends log bets, Sam's Home has a nice "#2 in Sunday League" rank
   card, then "Everyone's picks - Nothing here yet" (the stranger feed). Alex's
   bet, in Sam's own group, doesn't appear there. Home is what people open
   daily, so it should lead with "what your mates just did" (latest bets across
   my groups, who's top this week). **Fix (M):** merge recent bet posts across my
   groups on Home; this is also the natural home for the weekly winner. The
   "Follow a mate / Browse people" onboarding step is stranger-oriented and can go
   once the public surfaces are parked.
6. **Speed is fine:** the invite page transfers ~190-220 KB and shows its first
   heading in ~1.1s (fast 4G) / ~1.7s (slow 4G, 4x CPU throttle), measured locally -
   no need to optimise before launch.
7. **Logging by hand:** + button -> "Log a bet you've placed" -> form is 2 taps;
   scanning adds one. That is acceptable - the problem was where the bet went
   (see headline finding), not the number of taps.

## 5. Our own app: what's already good, and real problems found

**Already strong:** group invite links with per-group WhatsApp previews; winner
of the week + share cards; bad-beat cards; self-exclusion enforced by a database
trigger; stake limits; reality checks; BeGambleAware/GamCare/GAMSTOP links in
the footer; account deletion; settled bets cannot be edited or deleted (RLS +
trigger); kick-off/odds/streak pushes default OFF; demo mode; slip scanner with
multi-leg and bookmaker detection; dark default.

**Problems (verified in code):**
1. **(Fix built; needs your SQL step)** **A bet can be deleted or its stake changed after the result is known** - the
   policies only check `status = 'open'` (`supabase/schema.sql` ~345-352), and an
   open bet stays open until settlement (up to ~3h later). A losing bet can
   vanish from the board. *Trust-critical.*
2. **A client can write any status/return for its own open bet** - settlement
   runs in the user's own session, so "auto-settled" is not verifiable and
   `tipsters.js` calling records "verified" overstates it.
3. **(Fixed on side branch)** **Win-streak pushes get dropped**: `streak-reminders.js` marks a user as
   notified (line ~74) *before* it checks whether they have a push subscription
   (line ~108); anyone who enables push later never gets that milestone.
4. **Streak copy encourages betting frequency**: "Log a bet today to keep it
   going" (`streak-reminders.js:133`), plus the Home "N-day streak · log today"
   chip and streak freezes (`dailyStreak.js`). The research (and regulator
   guidance) says to avoid this on betting activity.
5. **Push permission is only requested from the Account page** - uptake will be
   very low. On iOS Safari outside an installed app, the Account page shows
   "This browser doesn't support push" with no hint to install.
6. Pick'em week uses local time while the rest of the app uses UTC (boundary
   mismatch near Sunday midnight).
7. **(Fixed on side branch)** Members whose only settled bets are voids appear on boards with £0
   (`settledCount` includes voids; `decidedCount` should gate).
8. `admin-analytics.js` and `streak-reminders.js` read tables without
   pagination - they silently truncate past ~1,000 rows.
9. The composer says "Share your next pick…", which frames the app as a tipping
   feed; "Bet again" is offered even on lost bets (loss-chasing optics).

## 6. Recommendations

Effort: **S** <2h, **M** half-day, **L** multi-day. "Migration" = SQL you must
apply by hand in Supabase.

### Change
| Change | Why | Effort |
|---|---|---|
| Replace streak nudges with non-betting reasons to return (a settle-up reminder, or weekly winner). Delete the `dueDaily` block; neutralise "keep it going" copy; split win-streak vs daily flags | Safer-gambling + avoids streak-break churn | S |
| WhatsApp-first sharing: a `wa.me` button with pre-filled text beside the share sheet (text-only fallback; images still via Web Share) | WhatsApp is where the group lives | S |
| Ask for push at a good moment (after joining a group / first logged bet), route iOS users via the install guide first; heal stale subscriptions app-wide | Push is only useful if it's on | M |
| Leaderboard: add an ROI tab with a minimum of 3 decided bets (pure JS; keep £ profit as default for now) | Fairer when stakes differ; `tipsters.js` already has the pattern | M |
| Align the landing page with the real pitch ("Who's the best bettor in your group?"); show the group leaderboard by default; make the empty-group "Log the first slip" open the log sheet | First-session clarity (section 5a) | Built on side branch |
| Re-word composer to "Share a bet you've placed"; hide "Bet again" on lost bets | Don't frame the app as a tipping/betting prompt | S |
| Notification defaults: keep settle + weekly winner on, everything else opt-in, add "pause all for 24h/7d" | Fatigue + safer gambling | M |
| Fix: streak milestone marked-before-subscription, void-only board rows (both **built on side branch**); pick'em UTC week (still open) | Real bugs | S |

### Add (in value-for-effort order)
| Add | Why | Effort |
|---|---|---|
| **Ship `claude/log-to-group`**: let "Log a bet" post to a group (built and tested; see headline) | Without it the scanner never feeds the leaderboard | Done - needs your "ship it" |
| **Home = your mates' latest bets** (merge recent posts across my groups; rank card stays on top) instead of an empty public feed | Home is the daily-open screen; right now it shows strangers' (empty) feed | Built on side branch |
| **Personalised invite landing** ("You're invited to *Sunday League* - 5 mates are in") via the existing edge function | The friend's first 10 seconds decide activation | M |
| **Trust lock**: block delete/stake-edit/hide-stake once the event has kicked off, or 10 minutes after logging if there's no kickoff time (marking results and settlement payouts still work) | Cherry-picking is the main way friend boards die | **Built and tested** (24 checks on real Postgres 16, including `created_at` / move-out-of-group tampering) on the side branch; **not live until you run the SQL block at the end of `supabase/schema.sql` in the Supabase SQL editor** (undo line included). A "logged before kickoff" badge is still open (S) |
| **Organiser toolkit**: weekly "who hasn't logged" nudge for the group admin, easy co-admin | The organiser burns out first | M |
| **One event competition**: a Boxing Day pick'em now (existing stakeless "Post a prediction" + the "Pick'em this week" board; zero build); later Six Nations (5 Feb-13 Mar 2027), Cheltenham (16-19 Mar), Grand National (Sat 10 Apr), Premier League final day (Sun 30 May) | Betting clusters around events; gives a deadline and a reason to open the app | S now, L for a free sweepstake draw |
| **Share a screenshot straight into Slipmates** (PWA Web Share Target) - Android/Chrome only, iOS unsupported | Logging friction is the main drop-off; works for the A53 | M |
| **More slip layouts** from real screenshots (William Hill, Betfred, Sky Bet, Ladbrokes/Coral) | Differentiator vs typing; no UK sync exists | S each |
| **Free-bet (stake-not-returned) flag** | Cited tracker complaint; needs one central `betProfit()` helper first | M-L |
| **Group activation metric** (groups with >=3 members, a bet each within 7 days) plus week-3/4 survival | You can't improve what you don't measure | S-M (fix pagination first) |
| **Season recap / "2026 in bets" card** (Pikkit's Instant Replay is the analogue) | Shareable, cheap; but little data yet - better as a Season 1 kickoff in January | M |
| Side awards: biggest odds landed, best price (CLV), most improved | Fun beats fair at small sizes | S-M |
| Optional "forfeit" text on a weekly contest (loser chooses a forfeit) | Stakes without money | S |

### Remove / park (flag-off, not deleted - same pattern as `VITE_SHOW_EXTRAS`)
| Park | Why |
|---|---|
| Public "Everyone's picks" feed, Tipsters tab, Bookmakers scoreboard, Discover groups, follow-a-stranger (`VITE_SHOW_PUBLIC`) | Friends-only launch; empty public feeds look dead; tipster content is treated as advertising by the ASA and GambleAware links tipster exposure to higher risk; moderation burden. The RLS policy "anyone signed in can read public bet posts" stays open at DB level, so this only hides UI. |
| Daily-streak chip + streak freezes | See problem 4 |
| Profit-only "winner" framing as the only ranking | Rewards big stakes; see ROI tab |
| Direct messages inbox (low priority) | WhatsApp already does this - don't invest further |

## 7. Suggested order

**This week (small, mostly no migration):** ship the log-to-group fix; landing-page/leaderboard/cold-start tweaks; streak copy + flag split; `wa.me`
button; `SHOW_PUBLIC` flag; the three bug fixes; composer wording; run the
weekend test; run a Boxing Day pick'em with the existing feature.
**Next 2-4 weeks:** trust lock (migration); contextual push + iOS install route;
ROI tab; activation metric; organiser nudge; more slip layouts as screenshots arrive.
**Later (only if the weekend test says the loop works):** one free event
competition (sweepstake draw or Last Man Standing, 2 lives); free bets;
season recap; Web Share Target; PWA->Play wrapper.
**Needs a human/legal decision first:** age assurance beyond a self-declared
DOB (ICO children's code exposure), a DPIA, affiliate disclosure wording, any
prize/pot language.

## 8. The weekend experiment (no code) and what to measure

Run a paper version in the **existing WhatsApp group**: everyone posts a
screenshot of every bet Saturday/Sunday; one person tallies and posts a
"winner of the weekend" on Sunday night. Watch behaviour, not opinions: who
posts, who goes quiet, who only posts wins, whether anyone asks "who's winning?"
unprompted, whether anyone says "I'd rather not". Then ask each mate one
question: **"Would you miss this if it stopped?"**

After ~2 weeks of real use, ask:
1. What made you open it? 2. What made you stop? 3. Did you log everything or
only some bets? Why? 4. Did the board feel fair? 5. Did seeing others' bets
change what you bet? (say it's fine to answer honestly) 6. What would make you
tell a mate to join?

Measure: % of members logging >=1 bet in two consecutive weeks; bets per active
member; same-day vs batch logging; unprompted invites; **week-3/4 group
survival** (the headline - ">=3 members, 1 bet each" is too easy to hit once).

### Ready-to-paste WhatsApp messages for the weekend test

**Kick-off (Friday):**
> Lads - quick experiment this weekend. Screenshot every bet you place Sat/Sun and drop it in here. I'll keep score and post a winner on Sunday night. No money changes hands, it's just bragging rights. In?

**Sunday night:**
> Weekend scoreboard 🏆 [name] takes it with +£X. Next best: [name]. Biggest hit: [name] landed [bet] at [odds]. Same again next weekend?

**Two weeks later (one question each):**
> Be honest - would you miss this if it stopped? And what annoyed you most about it?

**If it works,** the Slipmates version of the same thing: send the group's join link
(the link preview now shows the group name) and ask everyone to log the same
bets there instead of the chat.

## 9. Things not to do

- **No IOU ledger, pots, paid sweepstakes or anything that holds, moves or
  pools money.** Gambling Act 2005 s.12/s.13 (pool betting / betting
  intermediary) and sweepstake/lottery rules make this regulated territory.
  Get legal advice before any prize or stake feature.
- **No loss-chasing prompts** ("win it back", "rebet your last loser"), **no
  kick-off FOMO pushes**, **no streak pressure** on betting activity, **no
  rewards for staking more**.
- **No paywall on core stats** (a documented Pikkit complaint) and **no ads**
  (a documented Superbru/Pikkit complaint). Keep monetisation off.
- **No unlabelled affiliate links.** If you ever switch affiliate tags on,
  label them at the point of click ("Ad"/"Affiliate link"), show terms, avoid
  "risk free", and follow each bookmaker's own rules.
- **Don't claim scanner accuracy** you haven't measured.
- **Don't rush to the app stores.** Apple appears to push gambling-related
  apps (even free predictors/trackers) to a gambling age rating and sometimes
  rejects them (developer-forum reports, 2026 - anecdotal). The installable PWA
  already works.

## 10. Open questions / unverified

- Whether Apple/Google would accept a tracker with outbound bookmaker links (anecdotal only).
- What bet365 / Sky Bet / Betway share links contain and whether they're parseable by a stranger - **do not build an import parser until link samples are captured by hand.**
- Whether the self-declared 18+ gate is enough under the ICO children's code (the main privacy exposure, flagged as the largest risk by one agent).
- Online Safety Act duties for user-to-user content (low-medium, not verified against Ofcom).
- Real friend-group abandonment data: none found; the weekend test is the answer.

## 11. Key sources (snippet-level unless noted)

- Gambling Commission, lived experiences of gambling in teenage boys and young men (Dec 2025): gamblingcommission.gov.uk/report/lived-experiences-of-gambling-in-teenage-boys-and-young-men-qualitative
- Gambling Commission, habit-forming apps: gamblingcommission.gov.uk/licensees-and-businesses/guide/page/habit-forming-apps
- GambleAware/YouGov children and young people marketing report (Dec 2025)
- FCA, "Gaming trading" (apps and engagement features): fca.org.uk/publications/research-articles-fca-research/gaming-trading-how-trading-apps-could-be-engaging-consumers-worse
- Stakemate / Oddschecker (May 2026); Stream case study; SBC News
- Sky Bet Group Betting (SBC 2018, iGB); Premier League Last Fan Standing rules (2026/27)
- YouGov: World Cup sweepstakes (2018), Grand National (2023-24)
- Splash Sports (survivor/confidence pools); Superbru/Kicktipp scoring pages; Sofascore ranking rules
- Legal Sports Report (Underdog changes; BetBull closure); Trustpilot (Slips)
- ICO nudge-techniques guidance; CAP Code s16 / ASA tipster and affiliate advice
- Event dates (Jockey Club; Irish Rugby; Premier League) - re-check before use
