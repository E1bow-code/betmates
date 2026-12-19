// @ts-check
// Records Cup picks - and is the ONLY thing that can (cup_entries has no client write policy, see schema.sql).
// The caller sends the legs of a bet they just logged; this re-checks each one against OUR odds feed (cup.js) and
// stores the FEED's fixture, kickoff and price with a flat 1-unit stake. Nothing the client says about price, stake
// or time is trusted - only who they are (confirmed by Supabase Auth from their access token) and which game and
// result they picked. Missing config degrades to "not configured", never a crash.
import { createClient } from '@supabase/supabase-js'
import { cupByKey, verifyCupLeg, MAX_ENTRIES_PER_CUP } from '../../src/lib/cup.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SITE_URL = process.env.URL || 'https://slipmates.co.uk'
const MAX_LEGS_PER_CALL = 12

/** @param {unknown} body @param {number} [status] */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** @param {Request} req */
export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) return json({ error: 'The Cup is not configured.' }, 503)

  try {
    const { accessToken, cup: cupKey, legs, source } = await req.json()
    const cup = cupByKey(String(cupKey ?? ''))
    if (!accessToken || !cup || !Array.isArray(legs)) return json({ error: 'Bad request' }, 400)

    const authClient = createClient(SUPABASE_URL, ANON_KEY)
    const { data: userData, error: userError } = await authClient.auth.getUser(accessToken)
    if (userError || !userData?.user) return json({ error: 'Invalid or expired session.' }, 401)
    const userId = userData.user.id

    // The trusted fixture list: our own odds endpoint (cron-backed cache, then live, then sample data). Sample
    // data has no real kickoffs/prices, so a mock response must never be allowed to record entries.
    const res = await fetch(`${SITE_URL}/api/odds`)
    // 'espn' = real games but no prices (the Odds API allowance is spent): nothing to record a price from.
    if (!res.ok || ['mock', 'espn'].includes(res.headers.get('x-data-source') ?? '')) return json({ error: 'Live prices are unavailable right now, so picks cannot be checked. Try again soon.' }, 503)
    const fixtures = await res.json()
    if (!Array.isArray(fixtures)) return json({ error: 'Live prices are unavailable right now.' }, 503)

    const admin = /** @type {any} */ (createClient(SUPABASE_URL, SERVICE_ROLE_KEY))
    const { count } = await admin.from('cup_entries').select('id', { count: 'exact', head: true }).eq('cup', cup.key).eq('user_id', userId)
    let room = MAX_ENTRIES_PER_CUP - (count ?? 0)

    const now = Date.now()
    /** @type {Array<{ok: boolean, reason?: string, event?: string}>} */
    const results = []
    for (const leg of legs.slice(0, MAX_LEGS_PER_CALL)) {
      const checked = verifyCupLeg(leg ?? {}, fixtures, cup, now)
      if (checked.ok === false) {
        results.push({ ok: false, reason: checked.reason })
        continue
      }
      if (room <= 0) {
        results.push({ ok: false, reason: `You've reached the ${MAX_ENTRIES_PER_CUP}-pick limit for this cup.` })
        continue
      }
      const e = checked.entry
      // entered_at is left to the database default (now()) on purpose.
      const { error } = await admin.from('cup_entries').insert({
        cup: cup.key,
        user_id: userId,
        fixture_id: e.fixtureId,
        event: e.event,
        kickoff: e.kickoff,
        market: e.market,
        selection: e.selection,
        price: e.price,
        source: source === 'scanned' ? 'scanned' : 'logged'
      })
      if (error) {
        // 23505 = already picked this match: the first pick stands (it can't be swapped after seeing team news).
        results.push({ ok: false, reason: error.code === '23505' ? "You've already made a pick for that game - it can't be changed." : 'Could not save that pick.' })
        continue
      }
      room -= 1
      results.push({ ok: true, event: e.event })
    }
    return json({ results })
  } catch (err) {
    console.error('cup-enter:', err instanceof Error ? err.message : err)
    return json({ error: 'Something went wrong entering the cup.' }, 500)
  }
}

export const config = { path: '/api/cup-enter' }
