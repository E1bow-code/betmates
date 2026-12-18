// @ts-check
// Settles the signed-in user's own open bets right now, as the system. Opening the Tracker used to settle bets from the
// browser using the user's own login - fine when that was just bookkeeping, but it means the person who benefits from a
// result was the one writing it. A bet picked from the game list can now only be settled by the service role (see
// 'Who may settle a bet' in supabase/schema.sql), so the instant check lives here: same engine as the scheduled
// auto-settle (src/lib/settleEngine.js - ESPN first, then the credit-limited providers only for what it can't place),
// run for ONE user's bets, written with the service role so the database stamps the result 'auto'.
//
// Only who they are is trusted (Supabase Auth confirms the access token); the bets come from the database, never from the
// request. Missing config degrades to "nothing settled", never a crash.
import { createClient } from '@supabase/supabase-js'
import { worthCheckingResults } from '../../src/lib/settleWindow.js'
import { settleOpenEntries } from '../../src/lib/settleEngine.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SITE_URL = process.env.URL || 'https://slipmates.co.uk'
const MIN_GAP_MS = 60 * 1000

/** Per warm instance: one check per user a minute, so a user (or a script) can't turn this into a request cannon. */
/** @type {Map<string, number>} */
const lastRun = new Map()

/** @param {unknown} body @param {number} [status] */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** @param {Request} req */
export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) return json({ settled: 0, reason: 'not configured' })

  try {
    const { accessToken } = await req.json()
    if (!accessToken) return json({ error: 'Bad request' }, 400)
    const authClient = createClient(SUPABASE_URL, ANON_KEY)
    const { data: userData, error: userError } = await authClient.auth.getUser(accessToken)
    if (userError || !userData?.user) return json({ error: 'Invalid or expired session.' }, 401)
    const userId = userData.user.id

    const now = Date.now()
    if (now - (lastRun.get(userId) ?? 0) < MIN_GAP_MS) return json({ settled: 0, reason: 'checked a moment ago' })
    lastRun.set(userId, now)

    const admin = /** @type {any} */ (createClient(SUPABASE_URL, SERVICE_ROLE_KEY))
    const { data: rows } = await admin.from('bet_posts').select('id,user_id,sport,created_at,selections,stake').eq('user_id', userId).eq('status', 'open')
    /** @type {any[]} */
    const open = (rows ?? []).filter((/** @type {any} */ r) => worthCheckingResults(r))
    if (!open.length) return json({ settled: 0 })

    const results = await settleOpenEntries(open, { base: SITE_URL })
    const settledAt = new Date().toISOString()
    await Promise.all(
      results.map(({ entry, detailed, resolved }) => {
        /** @type {{status: string, settled_at: string, potential_return?: number, outcomes?: any[]}} */
        const update = { status: resolved.status, settled_at: settledAt }
        if (resolved.potentialReturnOverride !== undefined) update.potential_return = resolved.potentialReturnOverride
        if ((entry.selections?.length ?? 0) > 1) update.outcomes = detailed.outcomes
        return admin.from('bet_posts').update(update).eq('id', entry.id)
      })
    )
    return json({ settled: results.length })
  } catch (err) {
    console.error('settle-mine:', err instanceof Error ? err.message : err)
    return json({ settled: 0, error: 'Could not check results right now.' }, 500)
  }
}
