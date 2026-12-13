import { useBetSlip } from '../context/BetSlipContext.jsx'
import { useOddsFormat } from '../context/OddsFormatContext.jsx'
import { formatOdds } from '../utils/oddsFormat.js'

// Pinned above the bottom nav whenever the slip has picks in it but the
// sheet itself is closed (e.g. user backed out to go add another leg from
// a different fixture) - a visible reminder the slip isn't empty, and the
// way back into it - and, via the cross, a way to drop the picks without posting them.

export default function BetSlipBar() {
  const { legs, sheetOpen, openSheet, clearSlip } = useBetSlip()
  const { format } = useOddsFormat()

  if (!legs.length || sheetOpen) return null

  const combinedOdds = legs.reduce((acc, leg) => acc * leg.odds, 1)

  return (
    <div className="bet-slip-bar">
      <button type="button" className="bet-slip-bar-open" onClick={openSheet}>
        <span>
          {legs.length} pick{legs.length > 1 ? 's' : ''}
        </span>
        <span className="bet-slip-bar-odds">{formatOdds(combinedOdds, format)}</span>
      </button>
      {/* A pick used to stay stuck here until it was posted - with no way to just drop it. */}
      <button type="button" className="bet-slip-bar-clear" onClick={clearSlip} aria-label="Clear my picks">
        &times;
      </button>
    </div>
  )
}
