import { useEffect, useRef, useState } from 'react'
import { useOddsFormat } from '../context/OddsFormatContext.jsx'
import {
  PICKER_SPORTS,
  SPORT_LABEL,
  loadItemsForSport,
  normalizeItem,
  groupByCompetition,
  participantsFor,
  participantTypeFor
} from '../lib/quickPick.js'
import { formatOdds, parseOddsInput } from '../utils/oddsFormat.js'
import {
  FOOTBALL_MARKETS_BY_ID,
  KIND_FIELDS,
  MARGIN_OPTIONS,
  AT_LEAST_OPTIONS,
  extraFootballMarketGroups,
  buildFootballLeg
} from '../utils/footballMarkets.js'
import { formatKickoff, formatCountdown } from '../utils/format.js'
import { isLive } from '../utils/liveStatus.js'
import TeamBadge from './TeamBadge.jsx'
import PlayerPhoto from './PlayerPhoto.jsx'
import LiveBadge from './LiveBadge.jsx'

// How many upcoming games the pick list shows before "Show all".
const PICKER_PREVIEW_COUNT = 4

// Local calendar day (YYYY-MM-DD) of a kickoff, so "Boxing Day" means the viewer's 26 Dec.
function localDayKey(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatPickerDay(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

// One row in the Event picker's expanded list, or the single collapsed
// summary row once something's picked (selected=true, which swaps the
// click target to reopen the list and adds a "Change" hint) - a native
// <select> can't render a photo/countdown per option, which is the whole
// reason this replaced one. Reuses the exact .race-card/.fixture-team
// markup OddsListPage's own FixtureCard/FightCard/EventCard rows already
// use, just as a <button> instead of a <Link> (this doesn't navigate) and
// without the odds column (nothing's been priced yet at this point in the
// flow - Market/Selection are separate steps below).
function PickerEventRow({ sportKey, item, onSelect, selected }) {
  const participantType = participantTypeFor(sportKey)
  const kickoff = sportKey === 'racing' ? item.offTime : item.kickoff
  const Photo = participantType === 'player' ? PlayerPhoto : TeamBadge
  const photoProp = participantType === 'player' ? 'name' : 'team'
  const [a, b] = sportKey === 'racing' ? [null, null] : participantsFor(sportKey, item)

  return (
    <button
      type="button"
      className={selected ? 'race-card picker-event-row selected' : 'race-card picker-event-row'}
      onClick={() => onSelect(item.id)}
    >
      <div className="race-card-time">
        <span className="off-time">{formatKickoff(kickoff)}</span>
        {isLive(kickoff, sportKey) ? <LiveBadge /> : <span className="countdown">{formatCountdown(kickoff)}</span>}
      </div>
      <div className="race-card-main">
        {sportKey === 'racing' ? (
          <div className="race-card-title">
            {item.course} · {item.raceName}
          </div>
        ) : (
          <div className="race-card-title fixture-teams-row">
            <span className="fixture-team">
              {participantType && a && <Photo {...{ [photoProp]: a }} sport={sportKey} size={20} />}
              <span>{a}</span>
            </span>
            <span className="fixture-vs">v</span>
            <span className="fixture-team">
              {participantType && b && <Photo {...{ [photoProp]: b }} sport={sportKey} size={20} />}
              <span>{b}</span>
            </span>
          </div>
        )}
        <div className="race-card-meta">{sportKey === 'racing' ? `${item.runners?.length ?? 0} runners` : item.competition}</div>
      </div>
      {selected && <span className="race-card-fav picker-event-change">Change</span>}
    </button>
  )
}


// The form for a football market our feed doesn't price (corners, cards, shots, handicaps ...): the person picks the
// line / team / player and types the odds they were offered. Keyed by market in the parent so it starts blank each time.
function ExtraMarketForm({ market, fixture, onAdd }) {
  const [fields, setFields] = useState(() => ({ side: 'Over', line: market.line != null ? String(market.line) : '', atLeast: '1' }))
  const [oddsText, setOddsText] = useState('')
  const [error, setError] = useState('')
  const set = (name, value) => {
    setFields((f) => ({ ...f, [name]: value }))
    setError('')
  }
  const { homeTeam, awayTeam } = fixture
  const has = (name) => KIND_FIELDS[market.kind].includes(name)
  const teamChoices = market.kind === 'result3' || market.kind === 'margin' ? [homeTeam, 'Draw', awayTeam] : [homeTeam, awayTeam]

  function submit() {
    const res = buildFootballLeg({ market, fixture, fields, odds: parseOddsInput(oddsText) })
    if ('error' in res) {
      setError(res.error)
      return
    }
    onAdd(res.leg)
  }

  return (
    <div className="extra-market-form">
      <p className="extra-market-note">
        Not priced here - enter the line and the odds you were offered. We settle it for you when we can find the result; if not, you can mark it off yourself.
      </p>
      {has('pick') && (
        <label className="field">
          <span>Selection</span>
          <select value={fields.pick ?? ''} onChange={(e) => set('pick', e.target.value)}>
            <option value="">Choose</option>
            {(market.kind === 'yesno' ? ['Yes', 'No'] : teamChoices).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}
      {has('team') && (
        <label className="field">
          <span>Team</span>
          <select value={fields.team ?? ''} onChange={(e) => set('team', e.target.value)}>
            <option value="">Choose a team</option>
            {teamChoices.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}
      {has('margin') && fields.team !== 'Draw' && (
        <label className="field">
          <span>Winning margin</span>
          <select value={fields.margin ?? ''} onChange={(e) => set('margin', e.target.value)}>
            <option value="">Choose</option>
            {MARGIN_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}
      {has('side') && (
        <div className="extra-market-row">
          <label className="field">
            <span>Over / Under</span>
            <select value={fields.side} onChange={(e) => set('side', e.target.value)}>
              <option value="Over">Over</option>
              <option value="Under">Under</option>
            </select>
          </label>
          <label className="field">
            <span>Line</span>
            <input type="text" inputMode="decimal" placeholder="e.g. 9.5" value={fields.line} onChange={(e) => set('line', e.target.value)} />
          </label>
        </div>
      )}
      {market.kind === 'handicap' && (
        <label className="field">
          <span>Handicap</span>
          <input type="text" inputMode="decimal" placeholder="e.g. -1.5 or +1" value={fields.line} onChange={(e) => set('line', e.target.value)} />
        </label>
      )}
      {has('player') && (
        <label className="field">
          <span>Player</span>
          <input type="text" placeholder={market.hint ?? "Player's name"} value={fields.player ?? ''} onChange={(e) => set('player', e.target.value)} />
        </label>
      )}
      {has('atLeast') && (
        <label className="field">
          <span>How many (or more)</span>
          <select value={fields.atLeast} onChange={(e) => set('atLeast', e.target.value)}>
            {AT_LEAST_OPTIONS.map((n) => (
              <option key={n} value={String(n)}>
                {n}+
              </option>
            ))}
          </select>
        </label>
      )}
      {has('home') && (
        <div className="extra-market-row">
          <label className="field">
            <span>{homeTeam}</span>
            <input type="number" inputMode="numeric" min="0" max="20" value={fields.home ?? ''} onChange={(e) => set('home', e.target.value)} />
          </label>
          <label className="field">
            <span>{awayTeam}</span>
            <input type="number" inputMode="numeric" min="0" max="20" value={fields.away ?? ''} onChange={(e) => set('away', e.target.value)} />
          </label>
        </div>
      )}
      {has('text') && (
        <label className="field">
          <span>Your selection</span>
          <input type="text" placeholder={market.hint ?? 'Describe it'} value={fields.text ?? ''} onChange={(e) => set('text', e.target.value)} />
        </label>
      )}
      <label className="field">
        <span>Your odds</span>
        <input type="text" inputMode="text" placeholder="e.g. 2.5 or 6/4" value={oddsText} onChange={(e) => { setOddsText(e.target.value); setError('') }} />
      </label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button type="button" className="btn btn-primary" onClick={submit}>
        Add to slip
      </button>
    </div>
  )
}

// The Sport -> Event -> Market -> Selection picker, as boxes and dropdowns with a team search and a day filter -
// shared by the post sheet (BetBuilderSheet) and the "Log a bet you've placed" sheet (ManualEntrySheet), so nobody
// has to type a fixture by hand. It fetches the upcoming list for the chosen sport when it mounts, so mount it only
// while it's wanted. `onPick` gets the finished leg ({event, market, selection, odds, bookmaker, sport, kickoff,
// eventId, ...}); after a pick the Market choice resets so a second leg can be chosen from the same game.
export default function GamePicker({ onPick, title = 'Pick a game', emptyHint = 'You can still enter the bet by hand.', initialSport = 'football', startEventId = '', sport: controlledSport, onSportChange, handAction = null }) {
  const { format } = useOddsFormat()
  const [pickerSport, setPickerSport] = useState(controlledSport ?? initialSport)
  // With a `sport` prop the parent owns the choice (Log a bet has ONE Sport selector, shared with the form below and set
  // by a scan); without one the picker keeps its own, as the post sheet always did.
  useEffect(() => {
    if (controlledSport && controlledSport !== pickerSport) {
      setPickerSport(controlledSport)
      setPickerShowAll(false)
      setPickerSearch('')
      setPickerDay('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only follows the parent's choice; pickerSport is what it syncs
  }, [controlledSport])
  const [pickerItems, setPickerItems] = useState(null)
  const [pickerLoading, setPickerLoading] = useState(false)
  const [pickerEventId, setPickerEventId] = useState('')
  const [pickerMarketKey, setPickerMarketKey] = useState('')
  const [pickerEventListOpen, setPickerEventListOpen] = useState(true)
  const [pickerShowAll, setPickerShowAll] = useState(false)
  const [pickerSearch, setPickerSearch] = useState('')
  const [pickerDay, setPickerDay] = useState('')
  // The last pick made here, so the person sees it landed and knows they can add another market from the same game
  // (a same-game multi / bet builder) rather than the form just going quiet.
  const [lastAdded, setLastAdded] = useState(null)
  // Read once when the games arrive: the game to open on (adding a second market to the first pick's game).
  const startEventRef = useRef(startEventId)

  useEffect(() => {
    let cancelled = false
    setPickerLoading(true)
    setPickerItems(null)
    setPickerEventId('')
    setPickerMarketKey('')
    setPickerEventListOpen(true)
    setLastAdded(null)
    loadItemsForSport(pickerSport)
      .then((items) => {
        if (cancelled) return
        setPickerItems(items)
        const start = startEventRef.current
        startEventRef.current = ''
        if (start && items.some((i) => i.id === start)) {
          setPickerEventId(start)
          setPickerEventListOpen(false)
        }
      })
      .catch(() => {
        if (!cancelled) setPickerItems([])
      })
      .finally(() => {
        if (!cancelled) setPickerLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [pickerSport])

  const pickerDayKey = (item) => (item.kickoff ?? item.offTime ? localDayKey(item.kickoff ?? item.offTime) : '')
  const pickerDays = pickerItems ? [...new Set(pickerItems.map(pickerDayKey).filter(Boolean))].sort() : []
  const pickerFilterActive = Boolean(pickerSearch.trim() || pickerDay)
  const pickerQuery = pickerSearch.trim().toLowerCase()
  const pickerFiltered = !pickerItems
    ? pickerItems
    : pickerItems.filter((item) => {
        if (pickerDay && pickerDayKey(item) !== pickerDay) return false
        if (!pickerQuery) return true
        return [item.homeTeam, item.awayTeam, item.fighterA, item.fighterB, item.participantA, item.participantB, item.competition, item.course, item.raceName]
          .filter(Boolean)
          .some((n) => String(n).toLowerCase().includes(pickerQuery))
      })
  // Racing carries no `competition` field (course/raceName instead), same carve-out OddsListPage.jsx makes.
  const pickerGroups = pickerFiltered && pickerSport !== 'racing' ? groupByCompetition(pickerFiltered) : null
  // The first few games across the league groups, until "Show all" is tapped (or a search/day filter is on).
  let visibleGroups = pickerGroups
  if (pickerGroups && !pickerShowAll && !pickerFilterActive) {
    let left = PICKER_PREVIEW_COUNT
    visibleGroups = pickerGroups
      .map((g) => {
        const items = g.items.slice(0, Math.max(0, left))
        left -= items.length
        return { ...g, items }
      })
      .filter((g) => g.items.length)
  }

  const pickerItem = pickerItems?.find((i) => i.id === pickerEventId) ?? null
  const pickerNormalized = pickerItem ? normalizeItem(pickerSport, pickerItem) : null
  const pickerMarket = pickerNormalized?.markets.find((m) => m.key === pickerMarketKey) ?? null

  // Football only: the markets a bookmaker lists that our feed doesn't price, offered as "enter your own odds".
  const extraGroups = pickerSport === 'football' && pickerNormalized ? extraFootballMarketGroups(pickerNormalized.markets.map((m) => m.label)) : []
  const extraMarket = pickerMarketKey.startsWith('x:') ? FOOTBALL_MARKETS_BY_ID[pickerMarketKey.slice(2)] ?? null : null

  function handlePick(outcome) {
    onPick(outcome.leg)
    setLastAdded(outcome.leg)
    setPickerMarketKey('')
  }

  function handleExtraPick(leg) {
    onPick(leg)
    setLastAdded(leg)
    setPickerMarketKey('')
  }

  function selectPickerEvent(id) {
    setLastAdded(null)
    setPickerEventId(id)
    setPickerMarketKey('')
    setPickerEventListOpen(false)
  }

  return (
    <div className="quick-pick">
      <p className="quick-pick-title">{title}</p>
      <label className="field">
        <span>Sport</span>
        <select value={pickerSport} onChange={(e) => { setPickerSport(e.target.value); onSportChange?.(e.target.value); setPickerShowAll(false); setPickerSearch(''); setPickerDay('') }}>
          {PICKER_SPORTS.map((key) => (
            <option key={key} value={key}>
              {SPORT_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
      <div className="field">
        <span className="picker-event-label">
          Event
          {handAction && (
            <button type="button" className="link-button picker-hand-link" onClick={handAction.onClick}>
              {handAction.label}
            </button>
          )}
        </span>
        {pickerLoading ? (
          <div className="picker-event-status">Loading…</div>
        ) : !pickerItems?.length ? (
          <div className="picker-event-status">
            No upcoming {SPORT_LABEL[pickerSport] ?? ''} events to pick from right now. {emptyHint}
          </div>
        ) : pickerEventListOpen ? (
          <div className="picker-event-list">
            {pickerItems.length > PICKER_PREVIEW_COUNT && (
              <div className="picker-event-filters">
                <input
                  type="search"
                  aria-label="Search a team or fighter"
                  placeholder="Search a team…"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                />
                {pickerDays.length > 1 && (
                  <select aria-label="Day" value={pickerDay} onChange={(e) => setPickerDay(e.target.value)}>
                    <option value="">Any day</option>
                    {pickerDays.map((d) => (
                      <option key={d} value={d}>
                        {formatPickerDay(d)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
            {pickerFilterActive && !pickerFiltered.length && <div className="picker-event-status">Nothing matches that - try another team or day.</div>}
            {visibleGroups
              ? visibleGroups.map((group) => (
                  <div key={group.competition} className="league-group">
                    {pickerGroups.length > 1 && <h3 className="league-group-title">{group.competition}</h3>}
                    <div className="race-list">
                      {group.items.map((item) => (
                        <PickerEventRow key={item.id} sportKey={pickerSport} item={item} onSelect={selectPickerEvent} />
                      ))}
                    </div>
                  </div>
                ))
              : (
                  <div className="race-list">
                    {(pickerShowAll || pickerFilterActive ? pickerFiltered : pickerFiltered.slice(0, PICKER_PREVIEW_COUNT)).map((item) => (
                      <PickerEventRow key={item.id} sportKey={pickerSport} item={item} onSelect={selectPickerEvent} />
                    ))}
                  </div>
                )}
            {!pickerShowAll && !pickerFilterActive && pickerItems.length > PICKER_PREVIEW_COUNT && (
              <button type="button" className="btn btn-ghost btn-small" onClick={() => setPickerShowAll(true)}>
                Show all {pickerItems.length} games
              </button>
            )}
          </div>
        ) : (
          pickerItem && (
            <div className="race-list">
              <PickerEventRow
                sportKey={pickerSport}
                item={pickerItem}
                onSelect={() => setPickerEventListOpen(true)}
                selected
              />
            </div>
          )
        )}
      </div>
      {lastAdded && pickerNormalized && (
        <p className="picker-added" role="status">
          ✓ Added {lastAdded.selection} ({lastAdded.market}). Pick another market from this game below, or tap Change to choose another game.
        </p>
      )}
      {pickerNormalized && (
        <label className="field">
          <span>Market</span>
          <select value={pickerMarketKey} onChange={(e) => setPickerMarketKey(e.target.value)}>
            <option value="">{lastAdded ? 'Add another market from this game' : 'Choose a market'}</option>
            {extraGroups.length ? (
              <>
                {pickerNormalized.markets.length > 0 && (
                  <optgroup label="Priced by bookmakers">
                    {pickerNormalized.markets.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {extraGroups.map((g) => (
                  <optgroup key={g.group} label={`${g.group} - enter your own odds`}>
                    {g.markets.map((m) => (
                      <option key={m.id} value={`x:${m.id}`}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </>
            ) : (
              pickerNormalized.markets.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))
            )}
          </select>
        </label>
      )}
      {extraMarket && pickerItem && (
        <ExtraMarketForm key={extraMarket.id} market={extraMarket} fixture={pickerItem} onAdd={handleExtraPick} />
      )}
      {pickerMarket && (
        <label className="field">
          <span>Selection</span>
          <select
            value=""
            onChange={(e) => {
              const outcome = pickerMarket.outcomes.find((o) => o.name === e.target.value)
              if (outcome) handlePick(outcome)
            }}
          >
            <option value="">Choose a selection</option>
            {pickerMarket.outcomes.map((o) => (
              <option key={o.name} value={o.name} disabled={!o.best}>
                {o.name} {o.best ? `· ${formatOdds(o.best.decimal, format)}` : '(no price)'}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
