# Instructions for AI coding agents (Codex, Claude Code, etc.)

Slipmates is worked on by two people using different AI tools. Read these before
changing anything:

1. **[CLAUDE.md](CLAUDE.md)** - what the app is, the architecture, and the
   rules that must not break (settlement lives only in `betEvaluation.js`;
   every backend call goes through `dataStore.js` AND `localBackend.js`;
   missing API keys must degrade, never crash; money rounded at store time).
   It is written for Claude but applies to every agent.
2. **[ROADMAP.md](ROADMAP.md)** - what to work on next, in priority order.
3. **[CONTRIBUTING.md](CONTRIBUTING.md)**, section "Working as a pair" - how we
   avoid stepping on each other.

## Product direction (don't drift from this)

A **social page for friends**: per-sport leaderboards (football, UFC, boxing...)
for who's the best bettor, and one-tap bet sharing. It is **not** a
sports-advice app. There is **no AI coach** - it was removed on purpose. Don't
add features that call a paid LLM; `src/lib/aiKillSwitch.js` is the only
sanctioned gate and it is off unless `AI_ENABLED=true`.

## Rules of engagement

- **Claim before you start.** Put your tool/name next to the ROADMAP item (or
  tell the human). Another agent may be mid-way through the same one.
- **One branch per item, PRs only.** Never push to `master`, never force-push a
  branch someone else has checked out.
- **Check your work:** `npm test`, `npm run typecheck`, `npm run build` must
  all pass before you open a PR.
- **Free-tier constraint.** The owner cannot afford paid APIs. Don't add
  polling, paid services, or new scheduled functions without saying what they
  cost.
- **Comments explain why, not what**, and the existing ones carry real
  decisions - match that density, don't strip them.
- **Hand over cleanly:** when you stop mid-task, push the branch, open a draft
  PR, and write what's done / what's left in its description.
