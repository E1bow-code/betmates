// @ts-check
// Client-triggered instant check, called from TrackerPage on load - gives
// whoever's actually looking an up-to-the-minute result instead of waiting
// for the next scheduled run. netlify/functions/auto-settle.js covers the
// passive case (nobody has to open the app for a bet to stop saying
// "pending"), sharing the same evaluation rules from betEvaluation.js so the
// two never disagree on what counts as settled.
import * as dataStore from './dataStore.js'
import { worthCheckingResults } from './settleWindow.js'
import { settleOpenEntries } from './settleEngine.js'

export async function checkAndSettleBets(userId) {
  // Posted bets are settled by the server when there is one (only the system may settle a bet picked from the game list,
  // and what it settles is stamped as automatic - see settle-mine.js). Private Tracker entries never reach a board, so
  // they're still settled right here. With no backend (demo / local mode) both are settled here.
  const server = await dataStore.settleMyPostsOnServer()
  const [posts, manual] = await Promise.all([dataStore.listBetPostsByUser(userId), dataStore.listManualEntries(userId)])
  const open = [
    ...(server.server ? [] : posts.filter((p) => p.status === 'open').map((p) => ({ ...p, source: 'post' }))),
    ...manual.filter((m) => m.status === 'open').map((m) => ({ ...m, source: 'manual' }))
  ].filter((entry) => worthCheckingResults(entry)) // only bets whose games should be over - see settleWindow.js
  if (!open.length) return { settled: server.settled }

  const results = await settleOpenEntries(open)
  await Promise.all(
    results.map(async ({ entry, detailed, resolved }) => {
      // Only worth recording for a multi - a single-leg outcome is just the
      // bet's own status again, and badBeats.js only ever looks at multis.
      const outcomes = entry.selections.length > 1 ? detailed.outcomes : undefined
      if (entry.source === 'post') await dataStore.updateBetStatus(entry.id, resolved.status, resolved.potentialReturnOverride, outcomes, { by: 'auto' })
      else await dataStore.updateManualEntryStatus(entry.id, resolved.status, resolved.potentialReturnOverride, outcomes)
    })
  )
  return { settled: results.length + server.settled }
}
