// @ts-check
// WHEN is an open bet worth asking the scores API about? Pure and I/O-free so a
// Netlify cron can import it and `npm test` can cover it.
//
// This is a COST gate, not a settlement rule (what a bet pays lives only in
// betEvaluation.js). auto-settle.js used to request scores for every sport with
// ANY open bet on every run - including bets on matches that hadn't kicked off
// and bets too old for the API to answer - spending free-tier credits to learn
// nothing. With The Odds API's 500 credits/month that adds up fast, so a bet only
// becomes "worth checking" once its games should have finished, and stops being
// worth checking once it's older than the API's 3-day lookback (those need
// settling by hand, which the Tracker already offers).

// A football match is ~2h; a UFC card or a long tennis match runs longer. 3h after
// kickoff is "should be finished" for all of them without chasing results early.
export const FINISHED_AFTER_MS = 3 * 60 * 60 * 1000
// scores.js asks the Odds API for daysFrom=3, its free-tier maximum.
export const LOOKBACK_MS = 4 * 24 * 60 * 60 * 1000

// ESPN's scoreboard can be asked about any past day for free, so bets stay checkable far longer than The Odds
// API's 3 days allows (see espnResults.js).
export const RESULTS_LOOKBACK_MS = 22 * 24 * 60 * 60 * 1000

/** @typedef {{ created_at?: string|null, createdAt?: string|null, selections?: Array<{kickoff?: string|null}>|null }} WindowEntry */

/** @param {WindowEntry} entry @returns {number} ms since logged, NaN if unknown */
function ageOf(entry, now) {
  const createdRaw = entry.created_at ?? entry.createdAt
  const created = createdRaw ? new Date(createdRaw).getTime() : NaN
  return Number.isFinite(created) ? now - created : NaN
}

/** Should the games have finished by now? Kickoffs when known; otherwise how long ago the bet was logged. */
function shouldBeOver(/** @type {WindowEntry} */ entry, /** @type {number} */ now) {
  const kickoffs = (entry.selections ?? [])
    .map((leg) => (leg?.kickoff ? new Date(leg.kickoff).getTime() : NaN))
    .filter((t) => Number.isFinite(t))
  if (kickoffs.length) return kickoffs.every((t) => now - t >= FINISHED_AFTER_MS)
  // No kickoff recorded (a manual entry, say): all we know is when it was logged.
  const age = ageOf(entry, now)
  return Number.isFinite(age) ? age >= FINISHED_AFTER_MS : true
}

/**
 * Is this open bet worth looking up AT ALL - should its games be over, and is it recent enough for the free
 * results feed? The Odds API has its own, much shorter limit (worthCheckingScores below), applied per provider.
 * @param {WindowEntry} entry
 * @param {number} [now]
 * @returns {boolean}
 */
export function worthCheckingResults(entry, now = Date.now()) {
  const age = ageOf(entry, now)
  if (Number.isFinite(age) && age > RESULTS_LOOKBACK_MS) return false
  return shouldBeOver(entry, now)
}

/**
 * Same question for The Odds API, whose free tier only looks back 3 days and costs credits per call.
 * Accepts both row shapes: snake_case from the DB (auto-settle.js) and the camelCase
 * the app uses client-side (settlement.js).
 * @param {WindowEntry} entry
 * @param {number} [now]
 * @returns {boolean}
 */
export function worthCheckingScores(entry, now = Date.now()) {
  const age = ageOf(entry, now)
  if (Number.isFinite(age) && age > LOOKBACK_MS) return false
  return shouldBeOver(entry, now)
}
