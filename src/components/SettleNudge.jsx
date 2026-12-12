import { useState } from 'react'
import { Link } from 'react-router-dom'
import * as dataStore from '../lib/dataStore.js'
import { announceBetsChanged } from '../lib/betEvents.js'
import { useAsyncAction } from '../lib/useAsyncAction.js'
import { betsNeedingResult, isPost } from '../utils/needsResult.js'

const SHOW = 3

// The last resort: bets that should be long over but still say Pending because no results feed could settle them
// (an unusual market, a game nobody lists). Bets are settled automatically, so this only appears after a day of the
// automatic check failing. One drop-down per bet, no hunting through Tracker. Renders nothing when there's nothing to ask.
export default function SettleNudge({ entries, onChanged }) {
  const runAsync = useAsyncAction()
  const [busyId, setBusyId] = useState(null)
  const waiting = betsNeedingResult(entries)
  if (!waiting.length) return null

  async function setResult(entry, status) {
    if (!status) return
    setBusyId(entry.id)
    const ok = await runAsync(
      () => (isPost(entry) ? dataStore.updateBetStatus(entry.id, status) : dataStore.updateManualEntryStatus(entry.id, status)),
      "Couldn't save that result - try again"
    )
    setBusyId(null)
    if (ok) {
      announceBetsChanged()
      onChanged?.()
    }
  }

  return (
    <section className="result-prompt" aria-label="Bets waiting for a result">
      <h2 className="result-prompt-title">We couldn't find {waiting.length === 1 ? 'this result' : 'these results'} - how did {waiting.length === 1 ? 'it' : 'they'} go?</h2>
      <div className="result-prompt-list">
        {waiting.slice(0, SHOW).map((entry) => {
          const first = entry.selections?.[0] ?? {}
          return (
            <div key={entry.id} className="result-prompt-row">
              <div className="result-prompt-main">
                <span className="result-prompt-event">{first.event ?? 'Bet'}</span>
                <span className="result-prompt-pick">
                  {first.selection ?? ''}
                  {entry.selections?.length > 1 ? ` +${entry.selections.length - 1} more` : ''}
                </span>
              </div>
              <select
                className="status-select"
                aria-label={`Result for ${first.event ?? 'this bet'}`}
                value=""
                disabled={busyId === entry.id}
                onChange={(e) => setResult(entry, e.target.value)}
              >
                <option value="">Result…</option>
                <option value="won">Won</option>
                <option value="lost">Lost</option>
                <option value="void">Void</option>
              </select>
            </div>
          )
        })}
      </div>
      {waiting.length > SHOW && (
        <Link to="/tracker" className="result-prompt-more">
          {waiting.length - SHOW} more in Tracker →
        </Link>
      )}
    </section>
  )
}
