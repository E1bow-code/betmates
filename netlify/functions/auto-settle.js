// Scheduled function (see `config.schedule` below) - checks every open bet
// across every user against final scores and settles it automatically, the
// same way src/lib/settlement.js does when someone happens to visit their
// Tracker, except nobody has to visit anything for this one to run. Shares
// the win/lose/void rules with settlement.js via src/lib/betEvaluation.js so
// a scheduled run and a manual visit can never disagree on a result.
//
// Runs on the service-role key like every other scheduled function -
// nobody's signed in when a cron job fires, so there's no user access token
// for RLS to key off, and this needs to read/write every user's bets, not
// just one poster's own group.
//
// Results come from src/lib/settleEngine.js: ESPN's free scoreboard first (through this project's own
// /api/espn-results - no credits, any past day, and it carries corners/cards/scorers/fight results), then
// /api/scores (The Odds API / SportsGameOdds, 500 free credits a month) only for a leg ESPN couldn't place, and
// /api/racing-results for racing. All are cached per src/lib/apiCache.js, so a run landing soon after a user's own
// visit shares that work instead of repeating it.
// @ts-check
import { worthCheckingResults } from '../../src/lib/settleWindow.js'
import { settleOpenEntries } from '../../src/lib/settleEngine.js'
import { createClient } from '@supabase/supabase-js'
import { denyUnlessCron } from './_cronAuth.js'
import { withoutPaused } from './_pushGate.js'
import webpush from 'web-push'
import { notifyDiscord } from '../../src/lib/discordNotify.js'
import { agentEnabled } from '../../src/lib/agentSettings.js'

// Narrower than dataStore.js's BetPost/ManualEntry typedefs - this only
// selects the columns settlement actually needs, straight off the raw
// Postgrest row (snake_case), not the camelCase shape map* helpers produce.
/**
 * @typedef {object} SettleRow
 * @property {string} id
 * @property {string} user_id
 * @property {string} sport
 * @property {string} created_at
 * @property {any[]} selections
 * @property {number|null} stake
 * @property {{notification_prefs?: {betSettled?: boolean}}|null} profiles
 */
/** @typedef {SettleRow & {table: 'bet_posts'|'manual_entries'}} OpenEntry */
/** @typedef {OpenEntry & {status: string, potentialReturnOverride?: number, outcomes?: any[]}} SettledEntry */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const VAPID_PUBLIC_KEY = process.env.VITE_VAPID_PUBLIC_KEY
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY
const SITE_URL = process.env.URL || 'https://slipmates.co.uk'

/** @param {any[]} selections */
function eventSummary(selections) {
  return selections?.[0]?.event ?? 'Your bet'
}

/**
 * @param {Request} req
 * @returns {Promise<Response>}
 */
export default async (req) => {
  const _denied = denyUnlessCron(req)
  if (_denied) return _denied

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ settled: 0, reason: 'not configured' }), { status: 200 })
  }

  try {
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    const [{ data: posts }, { data: manual }] = await Promise.all([
      supabase.from('bet_posts').select('id,user_id,sport,created_at,selections,stake,profiles(notification_prefs)').eq('status', 'open'),
      supabase.from('manual_entries').select('id,user_id,sport,created_at,selections,stake,profiles(notification_prefs)').eq('status', 'open')
    ])
    // Supabase's untyped client sometimes infers the profiles(...) to-one
    // join as an array - it's a single row here, matching the FK.
    const postRows = /** @type {SettleRow[]} */ (/** @type {unknown} */ (posts ?? []))
    const manualRows = /** @type {SettleRow[]} */ (/** @type {unknown} */ (manual ?? []))

    // Only bets whose games should be over (and not too old for the API to answer) -
    // see settleWindow.js: asking for scores on unfinished matches burns free-tier credits.
    /** @type {OpenEntry[]} */
    const open = [
      ...postRows.map((p) => ({ ...p, table: /** @type {const} */ ('bet_posts') })),
      ...manualRows.map((m) => ({ ...m, table: /** @type {const} */ ('manual_entries') }))
    ].filter((entry) => worthCheckingResults(entry))
    if (!open.length) return new Response(JSON.stringify({ settled: 0 }), { status: 200 })

    // ESPN first (free, any past day), the credit-limited providers only for what it can't place - see
    // settleEngine.js. The engine never throws on a bad provider response; the try/catch below still isolates
    // a malformed row from the rest of the run.
    /** @type {SettledEntry[]} */
    const settledEntries = []
    try {
      const results = await settleOpenEntries(open, { base: SITE_URL })
      for (const { entry, detailed, resolved } of results) {
        // Only worth recording for a multi - see settlement.js's client-triggered twin, which applies the same restriction.
        settledEntries.push({ ...entry, ...resolved, outcomes: (entry.selections?.length ?? 0) > 1 ? detailed.outcomes : undefined })
      }
    } catch (evalErr) {
      console.error('auto-settle: evaluation error:', evalErr instanceof Error ? evalErr.message : evalErr)
    }
    if (!settledEntries.length) return new Response(JSON.stringify({ settled: 0 }), { status: 200 })

    const settledAt = new Date().toISOString()
    await Promise.all(
      settledEntries.map((entry) => {
        /** @type {{status: string, settled_at: string, potential_return?: number, outcomes?: any[]}} */
        const update = { status: entry.status, settled_at: settledAt }
        if (entry.potentialReturnOverride !== undefined) update.potential_return = entry.potentialReturnOverride
        if (entry.outcomes !== undefined) update.outcomes = entry.outcomes
        return supabase.from(entry.table).update(update).eq('id', entry.id)
      })
    )

    // "Bet settled" push, for whoever's opted in - same pattern as
    // alert-checks.js's kickoff reminders, just a different trigger condition.
    if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
      webpush.setVapidDetails('mailto:betmates@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
      const notifiable = settledEntries.filter((e) => e.profiles?.notification_prefs?.betSettled === true)
      if (notifiable.length) {
        const userIds = [...new Set(notifiable.map((e) => e.user_id))]
        const { data: allSubs } = await supabase.from('push_subscriptions').select('*').in('user_id', userIds)
        const subs = await withoutPaused(supabase, allSubs)
        /** @type {Map<string, any[]>} */
        const subsByUser = new Map()
        for (const sub of subs ?? []) {
          if (!subsByUser.has(sub.user_id)) subsByUser.set(sub.user_id, [])
          subsByUser.get(sub.user_id)?.push(sub)
        }

        const sends = notifiable.flatMap((entry) => {
          const userSubs = subsByUser.get(entry.user_id) ?? []
          const payload = JSON.stringify({
            title: entry.status === 'won' ? '🎉 Bet won!' : entry.status === 'void' ? 'Bet voided' : 'Bet lost',
            body: eventSummary(entry.selections),
            url: '/#/tracker'
          })
          return userSubs.map((sub) =>
            webpush
              .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, payload)
              .catch(() => null)
          )
        })
        await Promise.allSettled(sends)
      }
    }

    // Ping the operator on Discord that the settlement agent (Dex) did some
    // unattended work. No-ops unless DISCORD_WEBHOOK_URL is set, and can never
    // throw, so it neither changes behaviour without the webhook nor risks the
    // settlement that just succeeded. Awaited (not left dangling) so the POST
    // completes before this serverless invocation freezes.
    const won = settledEntries.filter((e) => e.status === 'won').length
    const lost = settledEntries.filter((e) => e.status === 'lost').length
    const voided = settledEntries.filter((e) => e.status === 'void').length
    // Dex's Discord voice can be muted from Agent HQ - the settlement above
    // still ran regardless. Fail-open.
    if (await agentEnabled(supabase, 'dex')) {
      await notifyDiscord(
        `🟢 **Dex · Settlement** — settled ${settledEntries.length} bet${settledEntries.length === 1 ? '' : 's'} (${won}W / ${lost}L / ${voided}V).`
      )
    }

    return new Response(JSON.stringify({ settled: settledEntries.length }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return new Response(JSON.stringify({ settled: 0, error: message }), { status: 200 })
  }
}

export const config = {
  // Every 3 hours: the one scheduled job the core loop (bet -> settle ->
  // leaderboard) needs, so friends' bets settle even when nobody has the Tracker
  // open. Each run only asks the scores API about bets whose games should be over
  // (settleWindow.js), and the Tracker settles on open anyway, so this stays well
  // inside The Odds API's free 500 credits/month. The other crons stay daily.
  schedule: '0 */3 * * *'
}
