// An unfinished slip, kept on this phone so a refresh, a dropped connection or iOS reclaiming the tab doesn't throw away
// a slip someone has half typed or hand-corrected after a scan. One draft per signed-in user. Offered back as "Resume"
// the next time Log a bet opens - never restored silently, and never kept after the slip is saved or deliberately discarded.
// Stored locally only (nothing is sent anywhere), and dropped after a week.

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const key = (userId) => `betmates:slipDraft:${userId}`

// The fields worth keeping. Anything not listed here (scan text, review cards, multi-bet scans) is rebuilt by scanning again.
const FIELDS = ['sport', 'event', 'market', 'selection', 'firstMeta', 'extraLegs', 'oddsInput', 'bookmaker', 'stake', 'groupId', 'hideStake', 'freeBet', 'betLink']

/** Is there anything in the form worth keeping? */
export function hasDraftContent(d) {
  return Boolean(d && (String(d.event ?? '').trim() || String(d.market ?? '').trim() || String(d.selection ?? '').trim() || (d.extraLegs?.length ?? 0) > 0 || String(d.oddsInput ?? '').trim() || String(d.stake ?? '').trim()))
}

export function saveDraft(userId, form, now = Date.now(), storage = globalThis.localStorage) {
  try {
    if (!userId || !hasDraftContent(form)) return false
    const data = {}
    for (const f of FIELDS) data[f] = form[f] ?? null
    storage.setItem(key(userId), JSON.stringify({ at: now, data }))
    return true
  } catch {
    return false
  }
}

/** @returns {Record<string, any> | null} */
export function readDraft(userId, now = Date.now(), storage = globalThis.localStorage) {
  try {
    if (!userId) return null
    const raw = storage.getItem(key(userId))
    if (!raw) return null
    const { at, data } = JSON.parse(raw)
    if (!data || !Number.isFinite(at) || now - at > MAX_AGE_MS || !hasDraftContent(data)) {
      storage.removeItem(key(userId))
      return null
    }
    return data
  } catch {
    return null
  }
}

export function clearDraft(userId, storage = globalThis.localStorage) {
  try {
    if (userId) storage.removeItem(key(userId))
  } catch {
    /* ignore */
  }
}

/** A few words for the Resume prompt: which slip it was. */
export function describeDraft(d) {
  const label = String(d?.event || d?.selection || '').trim()
  return label ? label.slice(0, 40) : 'a slip'
}
