import { useMemo } from 'react'
import { weeklyWinner } from '../utils/weeklyWinner.js'
import ShareLeaderboardButton from './ShareLeaderboardButton.jsx'
import { TrophyIcon } from './icons/Icons.jsx'

// A little trophy moment at the top of the group feed: who's up the most over the
// past 7 days. It's the "reason to open the app on a Sunday" and the one thing
// worth screenshotting into the group chat, so it carries its own Share button
// (the same branded leaderboard card the full board uses). Renders nothing when
// there's no honest winner (see weeklyWinner.js), so quiet weeks stay quiet.
export default function WinnerOfTheWeek({ posts, memberNames, currentUserId }) {
  const winner = useMemo(() => weeklyWinner(posts, memberNames), [posts, memberNames])
  if (!winner) return null

  const isYou = winner.userId === currentUserId
  return (
    <div className="winner-week" role="status">
      <span className="winner-week-icon" aria-hidden="true">
        <TrophyIcon width={22} height={22} />
      </span>
      <span className="winner-week-main">
        <span className="winner-week-label">Winner of the week</span>
        <span className="winner-week-name">{isYou ? 'You' : winner.name}</span>
        <span className="winner-week-sub">
          +£{winner.profit.toFixed(2)} on {winner.settledCount} {winner.settledCount === 1 ? 'bet' : 'bets'}
          {winner.runnerUp ? ` · ${winner.runnerUp.name} is next` : ''}
        </span>
      </span>
      <ShareLeaderboardButton
        name={winner.name}
        rank={1}
        profit={winner.profit}
        winRate={winner.winRate}
        roi={winner.roi}
        windowLabel="Week"
      />
    </div>
  )
}
