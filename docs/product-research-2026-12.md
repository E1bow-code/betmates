# Slipmates - product research & recommendations (9 Dec 2026)

What friend groups actually enjoy and hate about betting together, what the
competition does, what our own app already gets right, and what to change, add
and remove. Written for the owner (and anyone picking up the repo).

## 0. TL;DR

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
10. **One event competition**, not a template system: a Boxing Day predictor
    can be run today with the existing Predictor.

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

## 5. Our own app: what's already good, and real problems found

**Already strong:** group invite links with per-group WhatsApp previews; winner
of the week + share cards; bad-beat cards; self-exclusion enforced by a database
trigger; stake limits; reality checks; BeGambleAware/GamCare/GAMSTOP links in
the footer; account deletion; settled bets cannot be edited or deleted (RLS +
trigger); kick-off/odds/streak pushes default OFF; demo mode; slip scanner with
multi-leg and bookmaker detection; dark default.

**Problems (verified in code):**
1. **A bet can be deleted or its stake changed after the result is known** - the
   policies only check `status = 'open'` (`supabase/schema.sql` ~345-352), and an
   open bet stays open until settlement (up to ~3h later). A losing bet can
   vanish from the board. *Trust-critical.*
2. **A client can write any status/return for its own open bet** - settlement
   runs in the user's own session, so "auto-settled" is not verifiable and
   `tipsters.js` calling records "verified" overstates it.
3. **Win-streak pushes get dropped**: `streak-reminders.js` marks a user as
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
7. Members whose only settled bets are voids appear on boards with £0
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
| Re-word composer to "Share a bet you've placed"; hide "Bet again" on lost bets | Don't frame the app as a tipping/betting prompt | S |
| Notification defaults: keep settle + weekly winner on, everything else opt-in, add "pause all for 24h/7d" | Fatigue + safer gambling | M |
| Fix: streak milestone marked-before-subscription, void-only board rows, pick'em UTC week | Real bugs | S |

### Add (in value-for-effort order)
| Add | Why | Effort |
|---|---|---|
| **Trust lock**: block delete/stake-edit once the event has kicked off, or after a 10-minute grace window if there's no kickoff time; show "logged before kickoff" when known | Cherry-picking is the main way friend boards die | M-L (migration + trigger) |
| **Organiser toolkit**: weekly "who hasn't logged" nudge for the group admin, easy co-admin | The organiser burns out first | M |
| **One event competition**: a Boxing Day predictor now (existing Predictor, zero build); later Six Nations (5 Feb-13 Mar 2027), Cheltenham (16-19 Mar), Grand National (Sat 10 Apr), Premier League final day (Sun 30 May) | Betting clusters around events; gives a deadline and a reason to open the app | S now, L for a free sweepstake draw |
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

**This week (small, mostly no migration):** streak copy + flag split; `wa.me`
button; `SHOW_PUBLIC` flag; the three bug fixes; composer wording; run the
weekend test; run a Boxing Day predictor with the existing feature.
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
