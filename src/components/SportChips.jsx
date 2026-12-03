import { SPORT_LABEL } from '../lib/sportsConfig.js'

// "All sports | Football | UFC | Boxing" filter row shared by the group
// leaderboard and the global Explore boards. Renders nothing for a
// single-sport (or empty) set - a lone chip would filter nothing. The row
// scrolls sideways on a phone instead of clipping (see .leaderboard-sports).
export default function SportChips({ sports, value, onChange }) {
  if (!sports || sports.length < 2) return null
  return (
    <div className="mode-switcher leaderboard-sports" role="group" aria-label="Filter by sport">
      <button type="button" className={value === 'all' ? 'mode-tab active' : 'mode-tab'} onClick={() => onChange('all')}>
        All sports
      </button>
      {sports.map((key) => (
        <button key={key} type="button" className={value === key ? 'mode-tab active' : 'mode-tab'} onClick={() => onChange(key)}>
          {SPORT_LABEL[key] ?? key}
        </button>
      ))}
    </div>
  )
}
