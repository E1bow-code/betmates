import { SPORT_LABEL, CATEGORY_LABEL } from '../lib/sportsConfig.js'

// "All sports | Football | UFC" filter chips for a feed that has bets in more than one sport. Only the
// sports that actually have bets are offered, and nothing is shown for a single-sport (or empty) feed -
// a lone chip filters nothing. The leaderboards use BoardFilters (drop-downs) instead.
export default function SportChips({ sports = [], value, onChange }) {
  if (sports.length < 2) return null
  return (
    <div className="mode-switcher leaderboard-sports" role="group" aria-label="Filter by sport">
      <button type="button" className={value === 'all' ? 'mode-tab active' : 'mode-tab'} onClick={() => onChange('all')}>
        All sports
      </button>
      {sports.map((key) => (
        <button key={key} type="button" className={value === key ? 'mode-tab active' : 'mode-tab'} aria-pressed={value === key} onClick={() => onChange(key)}>
          {categoryName(key)}
        </button>
      ))}
    </div>
  )
}

export function categoryName(key) {
  return CATEGORY_LABEL[key] ?? SPORT_LABEL[key] ?? key
}
