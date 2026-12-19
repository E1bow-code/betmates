/* global Netlify -- provided by Netlify's edge runtime */
// For people opening an invite link, it also adds the group's name/size to the page (see injectInvite) so
// the sign-up screen can greet them by group.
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
import { isLinkPreviewBot, isValidInviteCode, previewMeta, injectMeta, injectInvite, injectMissingInvite } from '../../src/lib/joinPreview.js'

export default async (request, context) => {
  try {
    const bot = isLinkPreviewBot(request.headers.get('user-agent'))

    const url = new URL(request.url)
    const code = url.pathname.split('/')[2]
    if (!isValidInviteCode(code)) return

    const base = Netlify.env.get('VITE_SUPABASE_URL')
    const key = Netlify.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!base || !key) return

    const find = (select) =>
      fetch(`${base}/rest/v1/groups?select=${select}&invite_code=ilike.${code}&limit=1`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` }
      })
    // The host's first name is a nice-to-have: if that join ever fails, the plain lookup still greets by group.
    let lookup = await find('name,member_count,avatar_url,owner:profiles!created_by(display_name)')
    if (!lookup.ok) lookup = await find('name,member_count,avatar_url')
    if (!lookup.ok) return
    const [group] = await lookup.json()
    if (!group?.name) {
      // The lookup worked and found nothing: a mistyped or deleted invite. Tell the sign-up page so it can say so.
      // Never cached - the group may be created a moment later, and a stale "no such group" would be wrong.
      const missing = await context.next()
      const headers = new Headers(missing.headers)
      headers.delete('content-length')
      headers.set('content-type', 'text/html; charset=utf-8')
      headers.set('cache-control', 'no-store')
      return new Response(injectMissingInvite(await missing.text(), code), { status: 200, headers })
    }

    const page = await context.next()
    let html = await page.text()
    // Chat-app crawlers get the group's own link preview...
    if (bot) html = injectMeta(html, previewMeta({ name: group.name, memberCount: group.member_count, avatarUrl: group.avatar_url }), `${url.origin}${url.pathname}`)
    // ...and everyone (people included) gets the group's name and size as data, so the sign-up page can say
    // "You're invited to Sunday League" instead of the generic homepage.
    const out = injectInvite(html, { code, name: group.name, memberCount: group.member_count, avatarUrl: group.avatar_url, host: group.owner?.display_name })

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
