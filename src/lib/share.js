// Shared Web Share API helper with a clipboard fallback for browsers/
// contexts where navigator.share isn't available (desktop Chrome/Firefox,
// non-secure contexts). Returns how it went so callers can show the right
// confirmation copy ("Shared" vs "Copied"). 'shown' means nothing could be copied
// automatically, so the text was put on screen for the person to copy by hand.

// Copy without throwing: the async clipboard API first, then the old hidden-textarea route (which still works inside a
// tap in some in-app browsers that block the async one). False when neither worked.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // fall through to the older route
  }
  try {
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(box)
    box.select()
    box.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    box.remove()
    return ok
  } catch {
    return false
  }
}

export async function shareOrCopy({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url })
      return 'shared'
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled'
      // Fall through to clipboard on any other share failure.
    }
  }
  const full = url ? `${text}\n${url}` : text
  if (await copyText(full)) return 'copied'
  // Last resort: a browser prompt shows the text selected and ready to copy, instead of a raw "Write permission denied".
  window.prompt("Couldn't copy it automatically - copy this and send it:", full)
  return 'shown'
}

// A plain WhatsApp link with the message pre-filled. Text only (wa.me can't carry an image), so it's
// the fallback for desktop browsers and anywhere navigator.share isn't there; on a phone the native
// share sheet already lists WhatsApp.
export function whatsappUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function groupInviteUrl(inviteCode) {
  return `${window.location.origin}/join/${inviteCode}`
}

export function publicProfileUrl(friendCode) {
  return `${window.location.origin}/u/${friendCode}`
}

export function referralUrl(friendCode) {
  return `${window.location.origin}/r/${friendCode}`
}

// Points at the SENDER's own friend code, not the recipient's - opening it
// resolves the sender as "the friend" from the opener's side (see
// ChallengePage.jsx), landing them on the shared head-to-head/challenge
// view between the two of them either way round.
export function challengeUrl(friendCode) {
  return `${window.location.origin}/challenge/${friendCode}`
}
