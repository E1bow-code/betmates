// One place for every TheSportsDB call (crests, player photos, fighter history, player profiles).
//
// The shared free "test" key these used to hard-code ("3") started being refused with HTTP 403 for every
// request - every team crest, player photo and fighter photo in the app went back to initials at once, with
// the Netlify function logs full of "TheSportsDB: 403". So: try the owner's own key first
// (SPORTSDB_API_KEY - a registered/paid key is the durable fix), then TheSportsDB's current public free key,
// then the legacy one, and remember whichever worked so later calls go straight to it. Only 401/403 move on to
// the next key; a 404/429/5xx or an ordinary success comes straight back to the caller.
const BASE = 'https://www.thesportsdb.com/api/v1/json'
const FREE_KEYS = ['123', '3']

let preferred = null // module-level: lives as long as the warm function instance

export function sportsDbKeys(envKey = process.env.SPORTSDB_API_KEY) {
  return [...new Set([envKey, ...FREE_KEYS].filter(Boolean))]
}

// `path` is what comes after the key, e.g. "searchteams.php?t=Arsenal". `fetchImpl` is a seam for tests and for
// callers that want a timeout wrapper.
export async function sportsDbFetch(path, fetchImpl = (url) => fetch(url), envKey = process.env.SPORTSDB_API_KEY) {
  const keys = sportsDbKeys(envKey)
  const order = preferred && keys.includes(preferred) ? [preferred, ...keys.filter((k) => k !== preferred)] : keys
  let last = null
  for (const key of order) {
    const res = await fetchImpl(`${BASE}/${key}/${path}`)
    if (res.status === 401 || res.status === 403) {
      last = res
      continue
    }
    if (res.ok) preferred = key
    return res
  }
  return last
}

export function resetSportsDbKeyMemory() {
  preferred = null
}
