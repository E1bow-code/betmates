// "Share to Slipmates" from the phone's share sheet (Android/Chrome installed PWA - iOS has no
// Web Share Target). The manifest's share_target POSTs the screenshot to /share-target; the
// service worker can't open UI, so it parks the image in the Cache API and redirects into the
// app, which picks it up here and feeds it to the same slip scanner as "Choose a photo".
//
// Cache rather than a query string/IndexedDB: it's available in both the SW and the page with
// no extra permissions, and a Response carries the Blob and its type for free.
export const SHARE_PATH = '/share-target'
export const SHARE_CACHE = 'slipmates-shared-slip'
const SHARE_KEY = '/shared-slip'
const LINK_KEY = '/shared-link'
// A slip left unclaimed (shared while signed out, then forgotten) must not pop up days later.
export const SHARE_MAX_AGE_MS = 60 * 60 * 1000

export async function saveSharedSlip(file, cacheStorage = globalThis.caches, now = Date.now()) {
  if (!cacheStorage || !file || !file.size) return false
  const cache = await cacheStorage.open(SHARE_CACHE)
  await cache.put(
    SHARE_KEY,
    new Response(file, { headers: { 'content-type': file.type || 'image/jpeg', 'x-shared-at': String(now) } })
  )
  return true
}

// A shared link (Bet365's Bet Share can send a link instead of, or as well as, a picture). Stored as raw
// text - the app validates it - and capped, since it's whatever another app put in the share.
export async function saveSharedLink(text, cacheStorage = globalThis.caches, now = Date.now()) {
  const value = String(text ?? '').trim().slice(0, 2000)
  if (!cacheStorage || !value) return false
  const cache = await cacheStorage.open(SHARE_CACHE)
  await cache.put(LINK_KEY, new Response(value, { headers: { 'content-type': 'text/plain', 'x-shared-at': String(now) } }))
  return true
}

export async function takeSharedLink(cacheStorage = globalThis.caches, now = Date.now()) {
  if (!cacheStorage) return null
  try {
    const cache = await cacheStorage.open(SHARE_CACHE)
    const res = await cache.match(LINK_KEY)
    if (!res) return null
    await cache.delete(LINK_KEY)
    const sharedAt = Number(res.headers.get('x-shared-at'))
    if (!Number.isFinite(sharedAt) || now - sharedAt > SHARE_MAX_AGE_MS) return null
    return (await res.text()) || null
  } catch {
    return null
  }
}

// Returns the shared image as a File, or null. Always clears the slot, so it's one-shot.
export async function takeSharedSlip(cacheStorage = globalThis.caches, now = Date.now()) {
  if (!cacheStorage) return null
  try {
    const cache = await cacheStorage.open(SHARE_CACHE)
    const res = await cache.match(SHARE_KEY)
    if (!res) return null
    await cache.delete(SHARE_KEY)
    const sharedAt = Number(res.headers.get('x-shared-at'))
    if (!Number.isFinite(sharedAt) || now - sharedAt > SHARE_MAX_AGE_MS) return null
    const blob = await res.blob()
    if (!blob.size || !blob.type.startsWith('image/')) return null
    return new File([blob], 'shared-slip', { type: blob.type })
  } catch {
    return null // a missing/blocked Cache API just means no shared slip
  }
}
