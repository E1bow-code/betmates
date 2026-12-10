import { LEADERBOARD_CATEGORIES } from '../lib/sportsConfig.js'
import { LEADERBOARD_WINDOWS } from '../utils/dateWindows.js'
import { categoryName } from './SportChips.jsx'

// The sport + period controls of a leaderboard as two compact drop-downs on one line. They used to be two
// rows of chips (a dozen sports, then three periods) above the actual board. Every sport is always offered;
// ones nobody has results in yet sit under their own heading. `sports` = those with results.
export default function BoardFilters({ sport, onSport, sports = [], timeWindow, onWindow, showSport = true }) {
  const without = LEADERBOARD_CATEGORIES.filter((k) => !sports.includes(k))
  return (
    <div className="board-filters">
      {showSport && (
        <label className="board-filter">
          <span className="sr-only">Sport</span>
          <select value={sport} onChange={(e) => onSport(e.target.value)}>
            <option value="all">All sports</option>
            {/* Sports with results first, then the rest under their own heading, so an empty board is no surprise
                and the closed drop-down still shows the sport's full name. */}
            {sports.length > 0 && (
              <optgroup label="With results">
                {sports.map((key) => (
                  <option key={key} value={key}>
                    {categoryName(key)}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={sports.length > 0 ? 'No results yet' : 'Sports'}>
              {without.map((key) => (
                <option key={key} value={key}>
                  {categoryName(key)}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      )}
      <label className="board-filter">
        <span className="sr-only">Period</span>
        <select value={timeWindow} onChange={(e) => onWindow(e.target.value)}>
          {LEADERBOARD_WINDOWS.map((w) => (
            <option key={w.key} value={w.key}>
              {w.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
