// @ts-check
// Client-triggered instant check, called from TrackerPage on load - gives
// whoever's actually looking an up-to-the-minute result instead of waiting
// for the next scheduled run. netlify/functions/auto-settle.js covers the
// passive case (nobody has to open the app for a bet to stop saying
// "pending"), sharing the same evaluation rules from betEvaluation.js so the
// two never disagree on what counts as settled.
import * as dataStore from './dataStore.js'
import { worthCheckingScores } from './settleWindow.js'
import { apiKeysForSport, sgoEventIdForLeg } from './sportsConfig.js'
import { evaluateEntryDetailed, resolveSettlement } from './betEvaluation.js'

async function fetchScores(apiSportKeys, sgoIds) {
  if (!apiSportKeys.length && !sgoIds.length) return []
  const params = new URLSearchParams()
  if (apiSportKeys.length) params.set('keys', apiSportKeys.join(','))
  if (sgoIds.length) params.set('sgoIds', sgoIds.join(','))
  const res = await fetch(`/api/scores?${params}`)
  if (!res.ok) return []
  return res.json()
}

async function fetchRaceResults() {
  const res = await fetch('/api/racing-results')
  if (!res.ok) return []
  return res.json()
}

export async function checkAndSettleBets(userId) {
  const [posts, manual] = await Promise.all([dataStore.listBetPostsByUser(userId), dataStore.listManualEntries(userId)])
  const open = [
    ...posts.filter((p) => p.status === 'open').map((p) => ({ ...p, source: 'post' })),
    ...manual.filter((m) => m.status === 'open').map((m) => ({ ...m, source: 'manual' }))
  ].filter((entry) => worthCheckingScores(entry)) // only bets whose games should be over - see settleWindow.js (saves free-tier credits)
  if (!open.length) return { settled: 0 }

  const neededKeys = new Set()
  const neededSgoIds = new Set()
  let needsRacing = false
  for (const entry of open) {
    for (const leg of entry.selections) {
      if (leg.sport === 'racing') needsRacing = true
      for (const key of apiKeysForSport(leg.sport ?? entry.sport)) neededKeys.add(key)
      const sgoId = sgoEventIdForLeg(leg)
      if (sgoId) neededSgoIds.add(sgoId)
    }
  }
  if (!neededKeys.size && !neededSgoIds.size && !needsRacing) return { settled: 0 }

  const [games, raceResults] = await Promise.all([
    fetchScores([...neededKeys], [...neededSgoIds]),
    needsRacing ? fetchRaceResults() : Promise.resolve([])
  ])
  if (!games.length && !raceResults.length) return { settled: 0 }

  let settled = 0
  await Promise.all(
    open.map(async (entry) => {
      const detailed = evaluateEntryDetailed(entry, games, raceResults)
      const resolved = resolveSettlement(entry, detailed)
      if (!resolved) return
      // Only worth recording for a multi - a single-leg outcome is just the
      // bet's own status again, and badBeats.js only ever looks at multis.
      const outcomes = entry.selections.length > 1 ? detailed.outcomes : undefined
      if (entry.source === 'post') await dataStore.updateBetStatus(entry.id, resolved.status, resolved.potentialReturnOverride, outcomes)
      else await dataStore.updateManualEntryStatus(entry.id, resolved.status, resolved.potentialReturnOverride, outcomes)
      settled++
    })
  )
  return { settled }
}
