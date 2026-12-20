import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as dataStore from '../lib/dataStore.js'
import { CUPS, MIN_SETTLED_FOR_BOARD, MAX_ENTRIES_PER_CUP, computeCupBoard } from '../lib/cup.js'
import { formatWindow } from '../lib/eventTemplates.js'
import { TrophyIcon } from '../components/icons/Icons.jsx'
import CupShareButton from '../components/CupShareButton.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { PENDING_CUP_KEY } from '../lib/cupShare.js'

const cup = CUPS[0]

function daysUntil(iso) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
}

function stashCupIntent() {
  try {
    localStorage.setItem(PENDING_CUP_KEY, '1')
  } catch {
    /* storage blocked - they can still sign up from the homepage */
  }
}

// Signed-out /cup. The signed-in Cup page needs an account to enter picks; this page is the public
// explanation so a shared link isn't a generic sign-up form with no mention of the competition.
export default function CupPublicPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const started = Date.now() >= new Date(cup.startsAt).getTime()
  const ended = Date.now() > new Date(cup.endsAt).getTime()
  const board = useMemo(() => (data ? computeCupBoard(data.entries, data.names) : []), [data])

  useEffect(() => {
    document.title = `${cup.name} · Slipmates`
    stashCupIntent()
    dataStore
      .listCupEntries(cup.key)
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  return (
    <div className="legal-page cup-public">
      <div className="topbar">
        <Link to="/" className="back">
          &larr; Slipmates
        </Link>
        <h1 className="icon-row">
          <TrophyIcon width={22} height={22} /> {cup.name}
        </h1>
      </div>

      <p className="cup-public-lead">
        A free football competition from Boxing Day to New Year ({formatWindow(cup.startsAt, cup.endsAt)}). Log match-result
        picks before kickoff. We check them against our own prices, so nobody can mark their own win.
      </p>
      <p className="hint">Free to enter · football · 18+ only. Slipmates never takes bets or money - it only ranks picks.</p>

      <div className="account-section">
        <h2 className="market-title">{ended ? 'This Cup has finished' : started ? 'The Cup is on' : `Starts in ${daysUntil(cup.startsAt)} days`}</h2>
        <p className="hint">
          {ended
            ? 'The board below is the final result. Create a free account to keep a record of your own picks with your mates.'
            : 'Create a free account, join the Cup, then log a football match-result bet before kickoff. You can do that on your own - mates can join later.'}
        </p>
        {!ended && (
          <Link to="/" className="btn btn-primary" onClick={stashCupIntent}>
            Sign up to join the Cup
          </Link>
        )}
        {ended && (
          <Link to="/" className="btn btn-primary">
            Create a free account
          </Link>
        )}
      </div>

      <div className="account-section">
        <h2 className="market-title">How it works</h2>
        <ul className="hint" style={{ paddingLeft: 18 }}>
          <li>Picks must be logged before kickoff. We use our own clock, so a late pick is refused.</li>
          <li>Every pick counts as the same flat stake, at our price when you entered - not the odds or stake you typed.</li>
          <li>Results are settled automatically. Nobody can mark their own win.</li>
          <li>Only match-result (1X2) football picks count. Anything we can't check doesn't count.</li>
          <li>One pick per game, and it can't be changed. Up to {MAX_ENTRIES_PER_CUP} picks each.</li>
          <li>Ranked by points per settled pick. You need {MIN_SETTLED_FOR_BOARD} settled picks to qualify.</li>
        </ul>
      </div>

      <CupShareButton />

      <div className="account-section">
        <h2 className="market-title">Leaderboard</h2>
        {error && <div className="error">Couldn't load the board: {error}</div>}
        {!error && data === null && <div className="loading">Loading…</div>}
        {data && !board.length && (
          <EmptyState
            icon={<TrophyIcon width={26} height={26} />}
            title="No picks yet"
            subtitle={started ? 'Be the first on the board - sign up and log a football pick.' : 'The board fills once the Cup starts on Boxing Day.'}
          />
        )}
        {board.length > 0 && (
          <div className="leaderboard-list">
            {board.map((row, i) => (
              <div key={row.userId} className={i === 0 && row.qualified ? 'leaderboard-row leaderboard-row-top' : 'leaderboard-row'}>
                <span className="leaderboard-rank">{row.qualified ? `#${i + 1}` : '–'}</span>
                <span className="leaderboard-name">{row.name}</span>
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

      <p className="auth-footnote">
        Already have an account?{' '}
        <Link to="/" onClick={stashCupIntent}>
          Sign in
        </Link>
        {' · '}
        18+. Gamble responsibly.{' '}
        <a href="https://www.begambleaware.org" target="_blank" rel="noreferrer">
          BeGambleAware.org
        </a>
      </p>
    </div>
  )
}
