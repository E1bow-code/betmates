import Avatar from './Avatar.jsx'
import { demoLeaderboardRows } from '../lib/demoWorld.js'
import { formatSignedGBP } from '../utils/format.js'

// A static, illustrative group leaderboard shown on the logged-out landing
// (LandingPitch) so a first-time visitor can SEE what they're signing up for
// before handing over an email - the one thing the pitch was missing. The
// figures come from the same demo world as /groups/demo-group, so the example
// board and the live demo cannot disagree. aria-hidden because it's a
// decorative sample, not real standings a screen reader should announce.
export default function LandingPreview() {
  const rows = demoLeaderboardRows()
  return (
    <div className="landing-preview" aria-hidden="true">
      <div className="landing-preview-head">
        <span className="landing-preview-title">This week's board</span>
        <span className="landing-preview-tag">Example</span>
      </div>
      <div className="leaderboard-list">
        {rows.map((r) => (
          <div key={r.userId} className={r.rank === 1 ? 'leaderboard-row leaderboard-row-top' : 'leaderboard-row'}>
            <span className="leaderboard-rank">#{r.rank}</span>
            <Avatar name={r.name} size={24} />
            <span className="leaderboard-name">{r.name}</span>
            <span className={`leaderboard-pnl ${r.profit >= 0 ? 'tone-good' : 'tone-bad'}`}>
              {formatSignedGBP(r.profit)}
            </span>
            {/* Win rate first; the ROI half drops away on the smallest phones (see .landing-roi in style.css) so the row stays on one line. */}
            <span className="leaderboard-meta">
              {r.winRate === null ? '-' : `${r.winRate}% WR`}
              <span className="landing-roi">
                {' '}
                · {r.roi === null ? '-' : `${r.roi >= 0 ? '+' : ''}${r.roi}% ROI`}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
