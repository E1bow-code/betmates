// Bookmaker "share this bet" links (bet365's Bet Share, first). Two deliberately separate jobs:
//
//  1. ATTACH - keep the link on the bet so a mate can tap "Open bet link" and load it into their own
//     bookmaker app. Needs nothing from the bookmaker beyond the link being theirs.
//  2. IMPORT - turn the link into a logged bet. Only ever reads what the link text itself contains
//     (never fetches it: a link that opens on the bookmaker's servers is theirs to read, and their terms
//     on automated access haven't been cleared). Per-bookmaker importers live in IMPORTERS; there isn't
//     one yet because the real link formats haven't been collected (see the "Before building" list in the
//     plan). Until then every link falls through to manual entry with the link attached.
//
// Known real format (a Bet Share link, Dec 2026): https://www.bet365.com/s/r/<5-char code> - no query string,
// no fragment, just a short code that opens on bet365's servers. So nothing about the bet (selections, odds,
// stake) is in the link itself, which is why IMPORTERS has no bet365 entry: attach it, don't read it.
//
// A link is user-supplied text that ends up as a clickable button in other people's feeds, so only links
// on a bookmaker's own domain are accepted - at paste time AND again at render time, since the stored
// value could have been written by anyone with the app's public API key.

// Exact host or any subdomain of it. Add a bookmaker here only when it has a real share-link format.
const BOOKMAKER_HOSTS = [{ name: 'Bet365', hosts: ['bet365.com', 'bet365.co.uk'] }]

function hostMatches(hostname, domain) {
  return hostname === domain || hostname.endsWith('.' + domain)
}

// The first http(s) URL in a pasted blob (share text is usually "Check out my bet https://..." etc).
export function extractUrl(text) {
  const m = String(text ?? '').match(/https?:\/\/[^\s<>"')\]]+/i)
  return m ? m[0].replace(/[.,;:!?]+$/, '') : null
}

// -> { ok: true, url, bookmaker } | { ok: false, reason: 'empty' | 'no-link' | 'unsupported' }
export function parseBetLink(text) {
  const raw = extractUrl(text)
  if (!String(text ?? '').trim()) return { ok: false, reason: 'empty' }
  if (!raw) return { ok: false, reason: 'no-link' }
  let u
  try {
    u = new URL(raw)
  } catch {
    return { ok: false, reason: 'no-link' }
  }
  // https only, no credentials in the address (https://bet365.com@evil.example/ trick), sane length.
  if (u.protocol !== 'https:' || u.username || u.password || raw.length > 2000) return { ok: false, reason: 'unsupported' }
  const host = u.hostname.toLowerCase()
  const match = BOOKMAKER_HOSTS.find((b) => b.hosts.some((d) => hostMatches(host, d)))
  if (!match) return { ok: false, reason: 'unsupported' }
  return { ok: true, url: u.href, bookmaker: match.name }
}

// Render-time guard: the stored string must still pass the same test.
export function safeBetLink(url) {
  const r = parseBetLink(url)
  return r.ok && r.url === new URL(url).href ? r : null
}

// Same link pasted twice must not log two bets. Compared without the fragment/tracking noise.
export function betLinkKey(url) {
  try {
    const u = new URL(url)
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k)
    // the fragment is kept on purpose: some apps put the bet in it
    return (u.host + u.pathname + u.search + u.hash).toLowerCase()
  } catch {
    return String(url ?? '').toLowerCase()
  }
}

// Importers: bookmaker name -> (url) => { selections?, odds?, stake?, event? } | null, reading ONLY the URL
// text. Empty on purpose until real links are collected - see the header.
export const IMPORTERS = {}

export function importFromLink(parsed) {
  const importer = IMPORTERS[parsed.bookmaker]
  if (!importer) return null
  try {
    return importer(new URL(parsed.url)) ?? null
  } catch {
    return null // a link that changed format must fail safe, never save a wrong bet
  }
}
