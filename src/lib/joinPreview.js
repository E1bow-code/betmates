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

export function previewMeta({ name, memberCount }) {
  const clean = String(name ?? '').trim().slice(0, 60) || 'a group'
  const n = Number(memberCount)
  const crowd = Number.isFinite(n) && n > 1 ? `${n} mates are in. ` : ''
  return {
    title: `Join ${clean} on Slipmates`,
    description: `${crowd}Tap to join and see who's the best bettor in the group.`
  }
}

// Replace the content of one <meta> tag (matched by its property/name) in the
// page's own HTML, leaving everything else byte-for-byte as built.
function setMeta(html, attr, key, value) {
  const re = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`)
  return html.replace(re, (_m, open, close) => `${open}${escapeHtml(value)}${close}`)
}

export function injectMeta(html, { title, description }, url) {
  let out = html
  out = setMeta(out, 'property', 'og:title', title)
  out = setMeta(out, 'property', 'og:description', description)
  out = setMeta(out, 'property', 'og:url', url)
  out = setMeta(out, 'name', 'twitter:title', title)
  out = setMeta(out, 'name', 'twitter:description', description)
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
  return out
}
