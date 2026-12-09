/* global Netlify -- provided by Netlify's edge runtime */
// Gives group invite links (/join/CODE) their own link preview in WhatsApp,
// iMessage, Telegram and friends. Those apps read the raw HTML's <meta> tags and
// never run the app, so without this every invite shows the same generic
// Slipmates card. For a known link-preview crawler only, this looks the group up
// by its invite code and swaps its name (and size) into the tags; every real
// visitor - and any crawler when something goes wrong - gets the normal app,
// untouched. Returning nothing means "carry on as if I wasn't here".
//
// Reads with the service-role key (server-side only, never sent to a browser)
// and selects just name + member_count: the visitor already has the invite code
// to be on this URL, so this reveals nothing new. Without the Supabase env vars
// it simply does nothing (the "missing keys degrade, don't crash" contract).
import { isLinkPreviewBot, isValidInviteCode, previewMeta, injectMeta } from '../../src/lib/joinPreview.js'

export default async (request, context) => {
  try {
    if (!isLinkPreviewBot(request.headers.get('user-agent'))) return

    const url = new URL(request.url)
    const code = url.pathname.split('/')[2]
    if (!isValidInviteCode(code)) return

    const base = Netlify.env.get('VITE_SUPABASE_URL')
    const key = Netlify.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!base || !key) return

    const lookup = await fetch(`${base}/rest/v1/groups?select=name,member_count&invite_code=ilike.${code}&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    })
    if (!lookup.ok) return
    const [group] = await lookup.json()
    if (!group?.name) return

    const page = await context.next()
    const html = await page.text()
    const out = injectMeta(html, previewMeta({ name: group.name, memberCount: group.member_count }), `${url.origin}${url.pathname}`)

    const headers = new Headers(page.headers)
    headers.delete('content-length') // body changed size
    headers.set('content-type', 'text/html; charset=utf-8')
    headers.set('cache-control', 'public, max-age=300')
    return new Response(out, { status: 200, headers })
  } catch {
    return
  }
}

export const config = { path: '/join/*' }
