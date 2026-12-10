import { parseInvite } from './joinPreview.js'

// The invite data the edge function (netlify/edge-functions/join-preview.js) adds to the page for anyone
// who opens /join/CODE: the group's name and size. Read once on the sign-up screen so a friend is greeted
// with "You're invited to Sunday League" instead of the generic homepage. Null when absent/malformed
// (every non-invite visit, local dev, or if the edge function couldn't look the group up).
export function readInviteFromPage(doc = document) {
  const content = doc.querySelector('meta[name="slipmates-invite"]')?.getAttribute('content')
  return content ? parseInvite(content) : null
}

// Only trust it if it's the same code that was stashed for after sign-up (compared case-insensitively,
// like the database lookup) - never greet someone with a group they aren't about to join.
export function inviteMatchesPending(invite, pendingCode) {
  return Boolean(invite && pendingCode && invite.code.toLowerCase() === String(pendingCode).toLowerCase())
}
