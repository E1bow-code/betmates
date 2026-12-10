import { SPORT_LABEL, LEADERBOARD_CATEGORIES, CATEGORY_LABEL } from '../lib/sportsConfig.js'

// "All sports | Football | NBA | UFC | Boxing..." category row shared by the group leaderboard and
// Explore. Every sport is always offered - `sports` is the ones that currently have results (shown
// first, busiest first, and in full colour); the rest follow dimmed, and tapping one shows that
// sport's board with an honest "nobody yet". The row scrolls sideways on a phone (.leaderboard-sports).
export default function SportChips({ sports = [], value, onChange }) {
  const withResults = new Set(sports)
  const rest = LEADERBOARD_CATEGORIES.filter((key) => !withResults.has(key))
  const all = [...sports, ...rest]
  return (
    <div className="mode-switcher leaderboard-sports" role="group" aria-label="Leaderboard category">
      <button type="button" className={value === 'all' ? 'mode-tab active' : 'mode-tab'} onClick={() => onChange('all')}>
        All sports
      </button>
      {all.map((key) => (
        <button
          key={key}
          type="button"
          className={(value === key ? 'mode-tab active' : 'mode-tab') + (withResults.has(key) ? '' : ' is-empty')}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {CATEGORY_LABEL[key] ?? SPORT_LABEL[key] ?? key}
        </button>
      ))}
    </div>
  )
}

export function categoryName(key) {
  return CATEGORY_LABEL[key] ?? SPORT_LABEL[key] ?? key
}
