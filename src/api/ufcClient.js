// Same swappable-adapter shape as src/api/oddsClient.js and racingClient.js.

import { getMockFights, getMockFight } from '../data/mockUfcOdds.js'
import { espnDateKey } from '../lib/espnResults.js'
import { withoutFinishedFights } from '../utils/finishedFights.js'

const USE_MOCK = false

// Bouts ESPN says are over, from yesterday and today (a card runs past midnight). Fails soft to [] - a results hiccup
// must never hide the odds list.
async function fetchFinishedBouts() {
  try {
    const day = 24 * 60 * 60 * 1000
    const dates = [espnDateKey(Date.now() - day), espnDateKey(Date.now())].join(',')
    const res = await fetch(`/api/espn-results?sport=ufc&dates=${dates}`)
    if (!res.ok) return []
    const bouts = await res.json()
    return Array.isArray(bouts) ? bouts : []
  } catch {
    return []
  }
}

export async function fetchFights() {
  if (USE_MOCK) return getMockFights()
  const [res, finished] = await Promise.all([fetch('/api/ufc'), fetchFinishedBouts()])
  if (!res.ok) throw new Error(`Failed to load fights: ${res.status}`)
  // Fights that have already happened aren't offered as picks (and no longer show as LIVE).
  return withoutFinishedFights(await res.json(), finished)
}

export async function fetchFight(id) {
  if (USE_MOCK) return getMockFight(id)
  const res = await fetch(`/api/ufc?id=${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`Failed to load fight: ${res.status}`)
  return res.json()
}
