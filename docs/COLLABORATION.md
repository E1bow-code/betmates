# Working on Slipmates with more than one person (and more than one Claude)

Two people - the owner and a collaborator (Ryan) - may each have their own Claude working on this codebase.
New collaborator? Start with `docs/SETUP-FOR-RYAN.md` (getting set up from scratch).

These rules keep the two from colliding and keep the live site safe. They apply to **every** Claude session
and person that is not the owner's own main session. CLAUDE.md points here.

## The one rule that matters

**Nothing reaches the live site except by the owner merging it.** Netlify deploys whatever lands on `master`,
so nobody else pushes there - not directly, not "just a small fix", not to fix CI.

## How to work

1. **Work in your own copy.** A collaborator works in a fork of the repo (or, if given write access, only on a
   branch named `claude/<short-topic>`). Never commit to `master`.
2. **Start from the latest code.** Before each task: fetch the owner's `master` and bring your branch up to
   date. Also look at the open pull requests - if someone is already changing the same files, say so and pick
   a different task or wait.
3. **Keep changes small and single-purpose.** One pull request = one thing. Small changes rarely conflict and
   are quick for the owner to review.
4. **Open a pull request, don't merge it.** The description must say, in plain English: what changed, why, and
   how to see it working. List any of the "ask first" areas below that it touches.
5. **It has to pass the checks.** Run `npm test`, `npx eslint .`, `npm run typecheck` and `npm run build`. Say
   in the pull request if any are red and why.
6. **If you collide:** whoever merges second brings their branch up to date and resolves the conflict. When a
   conflict isn't obvious (both sides changed the same logic), stop and ask the owner rather than picking one.

## Ask first (don't change these without the owner's OK in the pull request)

- `src/lib/betEvaluation.js`, `src/lib/settleEngine.js`, `src/lib/settlement.js`, `netlify/functions/auto-settle.js`
  - the code that decides what a bet pays. One source of truth; tests must stay green.
- `supabase/schema.sql` - editing it does nothing until the SQL is applied to the live database, and only
  the owner's session applies it. If your change needs a database change, put the SQL in the pull request
  description and say so. Never try to run it yourself.
- `netlify/`, `netlify.toml`, scheduled-job times, `.claude/settings.json`, anything about environment
  variables, API keys or deploys.
- Anything paid or AI related (see "Parked features" in CLAUDE.md - they stay parked).

## Hard no's

- Never push to `master`, force-push, delete branches that aren't yours, or merge your own pull request.
- Never commit secrets, API keys, tokens or anyone's personal details (emails, names of real users). If you
  see one in the code, tell the owner instead of copying it anywhere.
- Never add a feature that takes or places real bets or holds money. Slipmates only tracks self-logged bets.
- Don't add a backend call in only one place: every data operation goes through `src/lib/dataStore.js` and has
  a matching version in `src/lib/localBackend.js` (see CLAUDE.md).

## What a collaborator's Claude can't and shouldn't do

It has no access to the live database, Netlify settings or API keys, and shouldn't ask for them. Anything
that needs them (applying SQL, checking live data, deploying) goes through the owner's session.

## Good first areas for a collaborator

The tipster/creator pages (`src/pages/TipsterKitPage.jsx`, `src/lib/referral.js`), copy and help text,
and small UI polish. These rarely overlap with the owner's work on settlement and the data layer.

## Ideas without code

Not everything needs a pull request. Members can send suggestions from Account -> "Suggest a change", and the
owner's session reads them.
