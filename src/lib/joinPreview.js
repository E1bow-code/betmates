// Link previews for group invite links (/join/CODE). Chat apps (WhatsApp,
// iMessage, Telegram...) don't run JavaScript - they fetch the URL and read the
// <meta> tags in the raw HTML - so out of the box every invite shows the same
// generic "Slipmates" card. netlify/edge-functions/join-preview.js uses these
// pure helpers to swap in the group's own name and size for those crawlers only;
// real visitors get the untouched app. No I/O here so it's trivially testable.

// The user-agents of link-preview fetchers. Deliberately a short allowlist of
// chat/social unfurlers - everything else (humans, search bots) is left alone.
const PREVIEW_BOTS = /whatsapp|facebookexternalhit|facebot|twitterbot|slackbot|telegrambot|discordbot|linkedinbot|skypeuripreview|applebot|imessage|signal|embedly|pinterest/i

export function isLinkPreviewBot(userAgent) {
  return PREVIEW_BOTS.test(userAgent ?? '')
}

// Invite codes are 6 chars of [A-Z0-9] (dataStore.createGroup). Accept a little
// wider so older/hand-made codes still work, but ONLY alphanumerics - the value
// goes into a database filter, so nothing with wildcards or operators gets in.
export function isValidInviteCode(code) {
  return /^[A-Za-z0-9]{3,24}$/.test(code ?? '')
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// A group's logo goes into a link preview and onto a page, and the group's creator can write that column to any string,
// so only an https image in this project's own public avatars bucket is ever used.
export function safeLogoUrl(url) {
  const u = String(url ?? '')
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/avatars\/[A-Za-z0-9._/-]+(\?v=\d+)?$/.test(u) ? u : null
}

export function previewMeta({ name, memberCount, avatarUrl }) {
  const clean = String(name ?? '').trim().slice(0, 60) || 'a group'
  const n = Number(memberCount)
  const crowd = Number.isFinite(n) && n > 1 ? `${n} mates are in. ` : ''
  const image = safeLogoUrl(avatarUrl)
  return {
    title: `Join ${clean} on Slipmates`,
    description: `${crowd}Tap to join and see who's the best bettor in the group.`,
    ...(image ? { image } : {})
  }
}

// Replace the content of one <meta> tag (matched by its property/name) in the
// page's own HTML, leaving everything else byte-for-byte as built.
function setMeta(html, attr, key, value) {
  const re = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`)
  return html.replace(re, (_m, open, close) => `${open}${escapeHtml(value)}${close}`)
}

// What the sign-up page needs to greet an invited friend by name: the group's name and size plus the
// invite code (so the page can check it's the same one that was stashed). Carried in a plain <meta>
// tag, which is data - never executed - so it needs no CSP change.
// First name only of whoever started the group ("host"): enough to say "Sam started this", nothing more.
export function firstNameOnly(displayName) {
  const first = String(displayName ?? '').trim().split(/\s+/)[0] ?? ''
  return first.slice(0, 24)
}

// Left out entirely when there's no name, so older pages and tests keep their exact shape.
const hostField = (h) => (firstNameOnly(h) ? { host: firstNameOnly(h) } : {})

export function inviteMetaTag({ code, name, memberCount, avatarUrl, host }) {
  const data = { code: String(code), name: String(name ?? '').trim().slice(0, 60), memberCount: Number(memberCount) || 0, avatarUrl: safeLogoUrl(avatarUrl), ...hostField(host) }
  return `<meta name="slipmates-invite" content="${escapeHtml(JSON.stringify(data))}" />`
}

export function injectInvite(html, data) {
  // A function replacer, not a string: a group name containing "$&" or "$1" must not be interpreted as a pattern.
  return html.replace('</head>', () => `${inviteMetaTag(data)}</head>`)
}

// Reads the tag back on the client. Returns null for anything missing or malformed.
export function parseInvite(content) {
  try {
    const data = JSON.parse(content)
    if (!data || typeof data.code !== 'string' || typeof data.name !== 'string' || !data.name) return null
    return { code: data.code, name: data.name.slice(0, 60), memberCount: Math.max(0, Number(data.memberCount) || 0), avatarUrl: safeLogoUrl(data.avatarUrl), ...hostField(data.host) }
  } catch {
    return null
  }
}

export function injectMeta(html, { title, description, image }, url) {
  let out = html
  out = setMeta(out, 'property', 'og:title', title)
  out = setMeta(out, 'property', 'og:description', description)
  out = setMeta(out, 'property', 'og:url', url)
  out = setMeta(out, 'name', 'twitter:title', title)
  out = setMeta(out, 'name', 'twitter:description', description)
  // The group's own logo as the preview picture, when it has one (otherwise the default card stays).
  if (image) {
    out = setMeta(out, 'property', 'og:image', image)
    out = setMeta(out, 'name', 'twitter:image', image)
    // The default tags describe the 1200x630 JPEG; a group logo is a 256px square PNG.
    out = setMeta(out, 'property', 'og:image:width', '256')
    out = setMeta(out, 'property', 'og:image:height', '256')
    out = setMeta(out, 'property', 'og:image:type', 'image/png')
  }
  out = out.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
  return out
}

// The opposite case: the lookup worked and there is NO group with this code (typed wrong, or the group was deleted).
// Said as data on the page so the sign-up screen can tell the friend, instead of showing the plain homepage as if
// nothing was wrong. Only added when the lookup itself succeeded - a failed lookup says nothing either way.
export function missingInviteMetaTag(code) {
  return `<meta name="slipmates-invite-missing" content="${escapeHtml(String(code))}" />`
}

export function injectMissingInvite(html, code) {
  return html.replace('</head>', () => `${missingInviteMetaTag(code)}</head>`)
}

// Returns the code, or null for anything that isn't a plausible invite code.
export function parseMissingInvite(content) {
  return isValidInviteCode(content) ? String(content) : null
}
