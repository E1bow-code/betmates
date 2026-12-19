// Stops the scheduled odds refreshes spending the last of the free Odds API credits.
// The provider's /v4/sports listing costs nothing but still reports how many credits are left (the
// x-requests-remaining header), so each ingest asks first and skips its run when the balance is nearly gone -
// leaving a little for a manual check and keeping the last good odds_cache list untouched rather than
// racing the allowance to zero. Fail-open: if the check itself can't be answered, the run goes ahead as before
// (an exhausted key just fails its fetches harmlessly).
export const MIN_CREDITS_TO_FETCH = 20

/** @param {string} apiKey @param {typeof fetch} [fetchFn] @returns {Promise<number|null>} credits left, or null when unknown */
export async function creditsRemaining(apiKey, fetchFn = fetch) {
  try {
    const res = await fetchFn(`https://api.the-odds-api.com/v4/sports/?apiKey=${apiKey}`)
    const header = res.headers.get('x-requests-remaining')
    if (header === null || header === '') return null
    const n = Number(header)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/** @param {number|null} remaining */
export const creditsTooLow = (remaining) => remaining !== null && remaining < MIN_CREDITS_TO_FETCH
