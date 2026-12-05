# Real odds, staying on the free tier

Goal: football + UFC odds from The Odds API (free: 500 credits/month, no charge
ever - when credits run out the API just stops answering and the app falls back
to sample data). Everything here is free: Netlify, Supabase and The Odds API
free plans.

## Why this exact setup
By default the app calls The Odds API *whenever someone opens a page*, so credit
use grows with traffic and 500 can go in days. This setup flips it: ONE scheduled
job fetches the odds twice a day into your own database, and every user reads
from there. Cost is fixed and small:

| What | Credits/month |
|---|---|
| Football (5 leagues, h2h, every 12h) | ~300 |
| UFC (every 12h) | ~60 |
| Settling finished bets (only asks about games that should be over) | the rest (~140) |

If the credits ever run out mid-month: odds stop refreshing and bets stop
auto-settling, but you can still settle by hand and nothing is charged.
Over/under goals and player props are off (they cost extra credits per request).
NBA/NFL/etc. stay off: their provider (SportsGameOdds) bills per event and a
live fallback would burn its free allowance quickly.

## Steps (all done in dashboards; never paste keys into chat or the repo)

1. **Get the key** at the-odds-api.com (free Starter plan).
2. **Supabase -> SQL Editor -> New query**, paste and Run:
   ```sql
   create table if not exists odds_cache (
     cache_key text primary key,
     sport text not null,
     payload jsonb not null,
     fetched_at timestamptz not null default now()
   );
   alter table odds_cache enable row level security;
   drop policy if exists "anyone can read odds cache" on odds_cache;
   create policy "anyone can read odds cache" on odds_cache for select using (true);
   ```
3. **Supabase -> Project settings -> API**: copy the **service_role** key
   (secret - it bypasses all security; only ever paste it into Netlify).
4. **Netlify -> site -> Site configuration -> Environment variables**, add:

   | Key | Value |
   |---|---|
   | `ODDS_API_KEY` | your Odds API key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the service_role key from step 3 |
   | `ODDS_INGEST_ENABLED` | `true` |
   | `ODDS_INGEST_SPORTS` | `none` (stops the other sports being fetched) |
   | `ODDS_LIVE_DISABLED` | `true` (user requests never spend credits) |

5. **Deploys -> Trigger deploy -> Deploy site.**
6. The first real data lands at the next 00:00 or 12:00 UTC run; until then the
   app shows sample odds. (`SUPABASE_SERVICE_ROLE_KEY` is also what lets the
   background settling and notification jobs work at all.)

Check usage any time in the Odds API dashboard.
