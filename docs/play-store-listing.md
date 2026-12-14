# Google Play listing pack (draft - nothing here is submitted)

Slipmates is a web app (PWA). The simplest route to Google Play is a **Trusted Web Activity (TWA)**: a thin Android
wrapper that opens https://slipmates.co.uk full screen. The site keeps updating itself; Play only holds the wrapper.

## What's already in place

| Requirement | Status |
|---|---|
| Web app manifest (name, short name, id, start_url, display standalone, theme + background colours) | Done (`vite.config.js`) |
| Icons: 192, 512, 512 maskable | Done (`public/icons/`) |
| Phone + desktop screenshots in the manifest | Done (`public/screenshots/`, 1080x2400 and 2400x1350) |
| HTTPS, service worker, installable | Done |
| Privacy policy at a public URL | Done: https://slipmates.co.uk/legal (Terms, Privacy, Responsible Gambling) |
| Account deletion inside the app | Done (Account -> Delete my account) - Play requires this |
| 18+ gate at sign-up | Done (date of birth check) |

## What's still needed (the owner must do these - they need the Play Console / a computer)

1. **Play Console developer account** - paid; identity + address verification.
2. **Package name** (e.g. `uk.co.slipmates.app`) and an **upload signing key**. Both are created when the wrapper is built (PWABuilder
   at pwabuilder.com, or Bubblewrap). Keep the keystore file and its password safe and OFF GitHub.
3. **`/.well-known/assetlinks.json`** on slipmates.co.uk, containing the package name and the signing certificate's SHA-256
   fingerprint, so Android opens the site with no browser bar. Add it at `public/.well-known/assetlinks.json` once the fingerprint
   exists (send it to the dev session and it takes two minutes).
4. **Store graphics:** 512x512 icon (have it), a **feature graphic 1024x500** (not made yet), and 2 to 8 phone screenshots
   (can reuse `public/screenshots/mobile-home.png` plus fresh ones - see the demo clips for ideas).
5. **Closed testing first.** New personal developer accounts are normally asked to run a closed test with about 12 testers for
   about 2 weeks before production access. Check the exact numbers in the Console. Start this early; it is the long pole.
6. **Forms in the Console:** content rating, target audience (18+ only), data safety, ads declaration (none), and the gambling declaration below.

## Store text (copy-paste)

**App name (30 max):** `Slipmates`

**Short description (80 max):** `Free football leaderboards for you and your mates. Track bets, settle scores. 18+`

**Full description (4000 max):**

> Slipmates is a free social leaderboard for friends who bet on football. It never takes bets or holds money - it only tracks the bets you log yourself and shows who is really good.
>
> - Group leaderboards by sport, week and all time, with a crown for whoever is top
> - Log a bet in seconds: pick the game from our fixtures, or scan your bet slip
> - Results settle automatically - nobody types in their own wins and losses
> - Head-to-head with a mate, win streaks, winner of the week and monthly champions
> - The Festive Cup: a free public leaderboard where every pick is checked by us before kickoff
> - Compare odds across bookmakers
>
> Slipmates does not offer gambling. You place any real bets with a licensed bookmaker of your choice. 18+ only. Please gamble responsibly - BeGambleAware.org, 0808 8020 133.

**Category:** Sports (alternative: Social).  **Tags:** sports, social, football.

**Contact email / website / privacy policy:** owner's support email; https://slipmates.co.uk; https://slipmates.co.uk/legal

## Data safety form (from the in-app privacy policy - re-check before submitting)

| Data | Collected | Why | Shared | Optional |
|---|---|---|---|---|
| Email address | Yes | Sign-in, account | No | No |
| Name (display name) | Yes | Shown on leaderboards | Other users see it | No |
| Date of birth | Yes | 18+ check only, never shown | No | No |
| User content (bets, comments, messages, photos, videos) | Yes | Core social features | Visible per the post's audience (group or public) | Yes |
| Push subscription / device token | If notifications on | Notifications | No | Yes |
| Product analytics (PostHog) | Only after consent | Understand usage | No sale; processor only | Yes |
| Crash/error logs | Yes | Fix bugs | No | No |

Encrypted in transit (HTTPS): yes. Deletion: in app (Account -> Delete my account) and on request.

## The gambling question (the main risk)

Google Play has strict rules for gambling apps. Slipmates does **not** accept bets or money, and says so, but it **shows odds and
links out to bookmakers** (some affiliate). That can be read as gambling-related. To give it the best chance:

- Declare it honestly as a **gambling-related, non-gambling** app (a tracker / social leaderboard); do not claim it is unrelated.
- Rate it 18+ and restrict the audience to adults.
- Keep the listing wording above ("does not offer gambling", licensed bookmakers, BeGambleAware).
- Expect extra review or a request for clarification. Have the privacy/legal page and responsible-gambling text ready to point to.
- If Google decides it needs gambling approval, the fallback is to stay a PWA (installable from the browser) - everything still works.

## Suggested order of work

1. Owner: create the Play developer account and start identity verification (it can take days).
2. Owner: build the wrapper with PWABuilder using https://slipmates.co.uk; download the package + signing key info.
3. Dev session: add `assetlinks.json` with the real fingerprint; make the 1024x500 feature graphic and fresh screenshots.
4. Owner: upload to closed testing, recruit ~12 testers, fill in the forms above, wait out the testing period.
5. Apply for production.
