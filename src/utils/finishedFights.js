// Fights that have already happened shouldn't be offered as picks or shown as "LIVE". The odds feed only knows a
// start time, so (see liveStatus.js) a bout is guessed to be "live" for hours after it starts. The free ESPN
// results feed knows which bouts have actually finished, so those are dropped from the list.
import { sameFighter } from '../lib/betEvaluation.js'

/**
 * @param {{fighterA?: string, fighterB?: string}} fight a fight from /api/ufc
 * @param {Array<{homeTeam: string, awayTeam: string}>} finishedBouts completed bouts from /api/espn-results?sport=ufc
 */
export function isFinishedFight(fight, finishedBouts) {
  if (!fight?.fighterA || !fight?.fighterB) return false
  return finishedBouts.some(
    (b) =>
      (sameFighter(b.homeTeam, fight.fighterA) && sameFighter(b.awayTeam, fight.fighterB)) ||
      (sameFighter(b.homeTeam, fight.fighterB) && sameFighter(b.awayTeam, fight.fighterA))
  )
}

export function withoutFinishedFights(fights, finishedBouts) {
  if (!Array.isArray(fights) || !finishedBouts?.length) return fights
  return fights.filter((f) => !isFinishedFight(f, finishedBouts))
}
