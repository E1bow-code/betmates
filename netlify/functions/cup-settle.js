// @ts-check
// Settles open Cup picks with the same automatic engine every other bet uses (settleEngine.js -> betEvaluation.js),
// so a Cup result can never disagree with a Tracker result. Runs every 3 hours but does nothing outside the cup's
// dates (plus a few days after, for late results), and only looks at picks whose game should be over - so it
// costs next to nothing when there is nothing to do. A pick that can't be settled automatically stays open:
// the Cup never accepts a hand-entered result.
import { createClient } from '@supabase/supabase-js'
import { denyUnlessCron } from './_cronAuth.js'
import { CUPS } from '../../src/lib/cup.js'
import { settleOpenEntries } from '../../src/lib/settleEngine.js'
import { worthCheckingResults } from '../../src/lib/settleWindow.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SITE_URL = process.env.URL || 'https://slipmates.co.uk'
const TAIL_MS = 4 * 24 * 60 * 60 * 1000

/** @param {Request} req */
export default async (req) => {
  const denied = denyUnlessCron(req)
  if (denied) return denied
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return new Response(JSON.stringify({ settled: 0, reason: 'not configured' }), { status: 200 })

  const now = Date.now()
  const active = CUPS.filter((c) => now >= new Date(c.startsAt).getTime() - 24 * 60 * 60 * 1000 && now <= new Date(c.endsAt).getTime() + TAIL_MS)
  if (!active.length) return new Response(JSON.stringify({ settled: 0, reason: 'no cup running' }), { status: 200 })

  try {
    const supabase = /** @type {any} */ (createClient(SUPABASE_URL, SERVICE_ROLE_KEY))
    const { data } = await supabase.from('cup_entries').select('id, event, kickoff, market, selection, price, entered_at').in('cup', active.map((c) => c.key)).eq('status', 'open')
    // Shaped like any other open bet so the shared engine can take it: one football leg, flat stake.
    const open = (data ?? [])
      .map((/** @type {any} */ r) => ({
        id: r.id,
        sport: 'football',
        created_at: r.entered_at,
        stake: 1,
        selections: [{ event: r.event, market: r.market, selection: r.selection, odds: Number(r.price), sport: 'football', kickoff: r.kickoff }]
      }))
      .filter((/** @type {any} */ e) => worthCheckingResults(e))
    if (!open.length) return new Response(JSON.stringify({ settled: 0 }), { status: 200 })

    const results = await settleOpenEntries(open, { base: SITE_URL })
    const settledAt = new Date().toISOString()
    await Promise.all(
      results
        // 'placed' is each-way only; nothing in the Cup is each-way, but never record anything unexpected.
        .filter(({ resolved }) => ['won', 'lost', 'void'].includes(resolved.status))
        .map(({ entry, resolved }) => supabase.from('cup_entries').update({ status: resolved.status, settled_at: settledAt }).eq('id', /** @type {any} */ (entry).id))
    )
    return new Response(JSON.stringify({ settled: results.length }), { status: 200 })
  } catch (err) {
    console.error('cup-settle:', err instanceof Error ? err.message : err)
    return new Response(JSON.stringify({ settled: 0, error: 'failed' }), { status: 200 })
  }
}

// Every 3 hours, like auto-settle. Cheap: returns immediately unless a cup is on and picks are due.
export const config = { schedule: '0 */3 * * *' }
