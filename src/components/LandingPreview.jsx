import Avatar from './Avatar.jsx'

// A static, illustrative group leaderboard shown on the logged-out landing
// (LandingPitch) so a first-time visitor can SEE what they're signing up for
// before handing over an email - the one thing the pitch was missing. It's
// deliberately fake data, clearly tagged "Example", and reuses the real
// .leaderboard-* styles so it matches the live board exactly instead of
// drifting into a bespoke marketing mock. aria-hidden because it's a
// decorative sample, not real standings a screen reader should announce.
const SAMPLE = [
  { rank: 1, name: 'Jess', profit: 142.5, meta: '61% WR · +18% ROI', top: true },
  { rank: 2, name: 'Danny', profit: 96.0, meta: '52% WR · +9% ROI' },
  { rank: 3, name: 'Priya', profit: 41.75, meta: '55% WR · +4% ROI' },
  { rank: 4, name: 'Marcus', profit: -23.4, meta: '47% WR · -6% ROI' }
]

export default function LandingPreview() {
  return (
    <div className="landing-preview" aria-hidden="true">
      <div className="landing-preview-head">
        <span className="landing-preview-title">This week's board</span>
        <span className="landing-preview-tag">Example</span>
      </div>
      <div className="leaderboard-list">
        {SAMPLE.map((r) => (
          <div key={r.rank} className={r.top ? 'leaderboard-row leaderboard-row-top' : 'leaderboard-row'}>
            <span className="leaderboard-rank">#{r.rank}</span>
            <Avatar name={r.name} size={24} />
            <span className="leaderboard-name">{r.name}</span>
            <span className={`leaderboard-pnl ${r.profit >= 0 ? 'tone-good' : 'tone-bad'}`}>
              {r.profit >= 0 ? '+' : '-'}£{Math.abs(r.profit).toFixed(2)}
            </span>
            {/* Win rate first; the ROI half drops away on the smallest phones (see .landing-roi in style.css) so the row stays on one line. */}
            <span className="leaderboard-meta">
              {r.meta.split(' · ')[0]}
              <span className="landing-roi"> · {r.meta.split(' · ')[1]}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
