import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import { isSupabaseConfigured } from '../lib/supabaseClient.js'
import { exitDemo } from '../lib/demoMode.js'
import { CUPS, MIN_SETTLED_FOR_BOARD, MAX_ENTRIES_PER_CUP, computeCupBoard, pickPoints } from '../lib/cup.js'
import { formatWindow } from '../lib/eventTemplates.js'
import { formatRelativeTime } from '../utils/format.js'
import Avatar from '../components/Avatar.jsx'
import UserLink from '../components/UserLink.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { CrownIcon, TrophyIcon } from '../components/icons/Icons.jsx'
import CupShareButton from '../components/CupShareButton.jsx'

const cup = CUPS[0]

function daysUntil(iso) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
}

// The public Festive Cup. Everything on this page is derived from picks the SERVER recorded (cup_entries), so it can
// be read as a result nobody can have typed in: see src/lib/cup.js for exactly what is checked and what is ignored.
export default function CupPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [joined, setJoined] = useState(() => dataStore.hasJoinedCup(cup.key))

  useEffect(() => {
    dataStore
      .listCupEntries(cup.key)
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  // Someone who joined before this existed (or logged bets earlier) has an empty "My picks": try their open football
  // bets once per visit. Safe to repeat - the server refuses anything already entered or already kicked off.
  const triedBackfill = useRef(false)
  useEffect(() => {
    if (!data || !joined || triedBackfill.current || data.entries.some((e) => e.userId === user.id)) return
    triedBackfill.current = true
    dataStore
      .enterExistingBetsInCup(cup.key, user.id)
      .then(({ entered }) => {
        if (!entered) return
        showToast(`${entered} of your existing ${entered === 1 ? 'bet was' : 'bets were'} entered in the cup.`)
        return dataStore.listCupEntries(cup.key).then(setData)
      })
      .catch(() => {})
  }, [data, joined, user.id, showToast])

  const board = useMemo(() => (data ? computeCupBoard(data.entries, data.names) : []), [data])
  const mine = useMemo(() => (data ? data.entries.filter((e) => e.userId === user.id) : []), [data, user.id])
  const started = Date.now() >= new Date(cup.startsAt).getTime()
  const ended = Date.now() > new Date(cup.endsAt).getTime()
  const winner = ended ? board.find((r) => r.qualified) : null

  function toggleJoin() {
    const next = !joined
    dataStore.setJoinedCup(cup.key, next)
    setJoined(next)
    showToast(next ? "You're in. Football bets you log before kickoff will be checked for the cup." : 'Left the cup on this device.')
    if (next) {
      // Bets already logged for games still to come count too (checked on our side exactly like a new one).
      dataStore
        .enterExistingBetsInCup(cup.key, user.id)
        .then(({ entered }) => {
          if (!entered) return
          showToast(`${entered} of your existing ${entered === 1 ? 'bet was' : 'bets were'} entered in the cup.`)
          return dataStore.listCupEntries(cup.key).then(setData)
        })
        .catch(() => {})
    }
  }

  return (
    <div>
      <div className="topbar">
        <Link to="/dashboard" className="back">
          &larr; Home
        </Link>
        <h1>{cup.name}</h1>
      </div>

      <p className="hint">
        {formatWindow(cup.startsAt, cup.endsAt)} · free to enter · football · 18+ only. It never takes bets or money - it only ranks picks.
      </p>

      <CupShareButton />

      {winner && (
        <div className="report-card">
          <div className="report-card-meta">Winner</div>
          <div className="report-card-title icon-row">
            <CrownIcon className="leader-crown" width={18} height={18} /> {winner.name} - {cup.name} champion · {winner.points > 0 ? '+' : ''}
            {winner.points.toFixed(2)} pts from {winner.settled} picks
          </div>
        </div>
      )}

      {!isSupabaseConfigured && (
        <div className="account-section">
          <div className="error">The Cup is checked on our server, so it needs a real Slipmates account (not demo mode).</div>
          <button type="button" className="btn btn-primary" onClick={exitDemo}>
            Create free account
          </button>
        </div>
      )}

      {isSupabaseConfigured && !ended && (
        <div className="account-section">
          <h2 className="market-title">{started ? 'Enter' : `Starts in ${daysUntil(cup.startsAt)} days`}</h2>
          <p className="hint">
            Log a football bet (or scan a slip) with the <strong>+</strong> button <strong>before kickoff</strong>. We check it against our own prices and
            record it. Nothing you type can change what it scores.
          </p>
          <button type="button" className={joined ? 'btn btn-secondary' : 'btn btn-primary'} onClick={toggleJoin}>
            {joined ? "You're in the cup - tap to leave" : 'Join the Festive Cup'}
          </button>
        </div>
      )}

      <div className="account-section">
        <h2 className="market-title">How it's checked</h2>
        <ul className="hint" style={{ paddingLeft: 18 }}>
          <li>Picks must be logged before kickoff. We use our own clock and our own kickoff times, so a late pick is refused.</li>
          <li>Every pick counts as the same flat stake, at <strong>our</strong> price when you entered - not the odds or stake you typed.</li>
          <li>Results are settled automatically. Nobody can mark their own win.</li>
          <li>Only match-result (1X2) football picks count so far. Anything we can't check doesn't count.</li>
          <li>One pick per game, and it can't be changed. Up to {MAX_ENTRIES_PER_CUP} picks each.</li>
          <li>Ranked by points per settled pick, so volume alone can't win. You need {MIN_SETTLED_FOR_BOARD} settled picks to qualify.</li>
        </ul>
      </div>

      <div className="account-section">
        <h2 className="market-title">Leaderboard</h2>
        {error && <div className="error">Couldn't load the board: {error}</div>}
        {!error && data === null && <div className="loading">Loading…</div>}
        {data && !board.length && (
          <EmptyState
            icon={<TrophyIcon width={26} height={26} />}
            title="No picks yet"
            subtitle={isSupabaseConfigured ? 'Be the first on the board once the cup starts.' : 'Create a free account to enter once the cup starts.'}
          />
        )}
        {board.length > 0 && (
          <div className="leaderboard-list">
            {board.map((row, i) => (
              <div key={row.userId} className={i === 0 && row.qualified ? 'leaderboard-row leaderboard-row-top' : 'leaderboard-row'}>
                <span className="leaderboard-rank">{row.qualified ? `#${i + 1}` : '–'}</span>
                <Avatar name={row.name} size={24} />
                <UserLink id={row.userId} displayName={row.name} className="leaderboard-name" />
                {i === 0 && row.qualified && <CrownIcon className="leader-crown" width={15} height={15} aria-label="Top of the board" />}
                <span className={row.points >= 0 ? 'leaderboard-pnl tone-good' : 'leaderboard-pnl tone-bad'}>
                  {row.points > 0 ? '+' : ''}
                  {row.points.toFixed(2)} pts
                </span>
                <span className="leaderboard-meta">
                  {row.won}/{row.settled} won
                  {!row.qualified && ` · ${MIN_SETTLED_FOR_BOARD - row.settled} more settled to qualify`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {mine.length > 0 && (
        <div className="account-section">
          <h2 className="market-title">My picks</h2>
          <div className="report-list">
            {mine.map((e) => (
              <div key={e.id} className="report-card">
                <div className="report-card-meta">
                  {e.event} · picked {formatRelativeTime(e.enteredAt)} · {e.status === 'open' ? 'waiting' : e.status}
                </div>
                <div className="report-card-title">
                  {e.selection} @ {e.price.toFixed(2)}
                  {e.status !== 'open' && ` · ${pickPoints(e) > 0 ? '+' : ''}${pickPoints(e).toFixed(2)} pts`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
