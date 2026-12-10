import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useQuickAdd } from '../context/QuickAddContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import { fetchSportsNews } from '../api/newsClient.js'
import { computeStats } from '../utils/trackerStats.js'
import { formatRelativeTime } from '../utils/format.js'
import { LEADERBOARD_WINDOWS, isWithinWindow } from '../utils/dateWindows.js'
import { computeTipsterRankings } from '../utils/tipsters.js'
import { leaderboardSports } from '../utils/groupLeaderboard.js'
import { SHOW_EXTRAS, SHOW_PUBLIC } from '../lib/features.js'
import UserLink from '../components/UserLink.jsx'
import SportChips, { categoryName } from '../components/SportChips.jsx'
import { computeBookmakerScoreboard } from '../utils/bookmakerScoreboard.js'
import { computeTrendingPicks } from '../utils/trending.js'
import TipsterLeaderboard from '../components/TipsterLeaderboard.jsx'
import LeaderboardPodium from '../components/LeaderboardPodium.jsx'
import BookmakerScoreboard from '../components/BookmakerScoreboard.jsx'
import FplPanel from '../components/FplPanel.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Avatar from '../components/Avatar.jsx'
import PullToRefresh from '../components/PullToRefresh.jsx'
import ShareLeaderboardButton from '../components/ShareLeaderboardButton.jsx'
import SportHeroBanner from '../components/SportHeroBanner.jsx'
import SportIcon from '../components/icons/SportIcons.jsx'
import { TrophyIcon, TargetIcon, BankIcon, NewsIcon, FlameIcon } from '../components/icons/Icons.jsx'

const CHIP_PILL = 'chip chip--pill chip--md chip--outline'
const CHIP_PILL_ACTIVE = 'chip chip--pill chip--md chip--solid-accent'

// Global rankings and content that aren't about your specific groups or
// friends - Leaderboard/Tipsters/Bookmakers/News/Fantasy used to be tabs
// crammed onto the Mates page (src/pages/SocialFeedPage.jsx) alongside real
// group/friend content; they've moved here so Mates (now split into
// GroupsHomePage.jsx/FriendsPage.jsx) stays about your own social graph and
// this page stays about everyone/everything. Reached from MoreMenu.jsx, not
// BottomNav - like Discover, it's one tap away rather than a
// primary tab.
//
// Leaderboard/Bookmakers unlike components/Leaderboard.jsx (scoped to one
// group's posts, embedded in GroupFeedPage) rank everyone the user can see a
// settled bet from at all - their own groups' posts plus the public feed -
// since "who's actually good at this" is more interesting across everything
// than locked to a single group.
export default function ExplorePage() {
  const { user } = useAuth()
  const quickAdd = useQuickAdd()
  const [tab, setTab] = useState('leaderboard')
  const [feed, setFeed] = useState(null)
  const [publicFeed, setPublicFeed] = useState(null)
  // Closing lines for the fixtures the public feed touches, keyed
  // {eventId|marketKey|outcomeName} (see dataStore.getClosingLines). Feeds
  // the tipster board's CLV stat; empty until snapshots exist, in which case
  // CLV simply doesn't show.
  const [closes, setCloses] = useState({})
  const [news, setNews] = useState(null)
  const [followedParticipants, setFollowedParticipants] = useState(null)
  const [newsFilter, setNewsFilter] = useState('all')
  const [leaderboardWindow, setLeaderboardWindow] = useState('all')
  // 'all' or a sport key - the global "best bettor in football / UFC / boxing" filter
  const [sport, setSport] = useState('all')
  // 'everyone' = bets people posted publicly (anyone on Slipmates); 'mates' = bets posted into groups you're in.
  const [scope, setScope] = useState('everyone')

  useEffect(() => {
    if ((tab === 'leaderboard' || tab === 'bookmakers') && feed === null) refreshOwnFeed()
    if ((tab === 'leaderboard' || tab === 'tipsters' || tab === 'bookmakers') && publicFeed === null) refreshPublicFeed()
    if (tab === 'news' && news === null) refreshNews()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const leaderboardRows = useMemo(() => {
    if (feed === null || publicFeed === null) return null
    const names = new Map()
    const byUser = new Map()
    for (const post of scope === 'everyone' ? publicFeed : feed) {
      if (post.stakeHidden) continue
      if (sport !== 'all' && post.sport !== sport) continue
      if (post.settledAt && !isWithinWindow(post.settledAt, leaderboardWindow)) continue
      const name = post.memberNames?.[post.userId] ?? post.authorName ?? 'Someone'
      if (!names.has(post.userId)) names.set(post.userId, name)
      if (!byUser.has(post.userId)) byUser.set(post.userId, [])
      byUser.get(post.userId).push(post)
    }
    return [...byUser.entries()]
      .map(([userId, posts]) => ({ userId, name: names.get(userId), ...computeStats(posts) }))
      .filter((row) => row.settledCount > 0)
      .sort((a, b) => b.profit - a.profit)
  }, [feed, publicFeed, leaderboardWindow, sport, scope])

  // Sports that have settled bets anywhere the user can see - drives the chips.
  const boardSports = useMemo(() => leaderboardSports((scope === 'everyone' ? publicFeed : feed) ?? []), [feed, publicFeed, scope])

  // Once the public feed loads, pull the closing lines for every fixture its
  // posts reference so the tipster board can show each tipster's CLV.
  // Best-effort - a failure just leaves CLV absent (the board still ranks by ROI).
  useEffect(() => {
    if (!publicFeed) return
    const fixtureIds = publicFeed.flatMap((post) => (post.selections ?? []).map((s) => s.eventId)).filter(Boolean)
    dataStore.getClosingLines(fixtureIds).then(setCloses).catch(() => {})
  }, [publicFeed])

  const tipsterRankings = useMemo(
    () => computeTipsterRankings(publicFeed, leaderboardWindow, closes, sport),
    [publicFeed, leaderboardWindow, closes, sport]
  )

  const bookmakerRows = useMemo(() => {
    if (feed === null || publicFeed === null) return null
    return computeBookmakerScoreboard([...feed, ...publicFeed])
  }, [feed, publicFeed])

  const trendingPicks = useMemo(() => (publicFeed ? computeTrendingPicks(publicFeed) : []), [publicFeed])

  const filteredNews = useMemo(() => {
    if (!news || newsFilter !== 'mine' || !followedParticipants?.length) return news
    const names = followedParticipants.map((p) => p.name.toLowerCase())
    return news.filter((item) => names.some((name) => item.title.toLowerCase().includes(name)))
  }, [news, newsFilter, followedParticipants])

  function refreshOwnFeed() {
    return dataStore.listFeedForUser(user.id).then(setFeed)
  }

  function refreshPublicFeed() {
    return dataStore.listPublicFeed(user.id).then(setPublicFeed)
  }

  function refreshNews() {
    return Promise.all([
      fetchSportsNews()
        .then(setNews)
        .catch(() => setNews([])),
      dataStore
        .listFollowedParticipants(user.id)
        .then(setFollowedParticipants)
        .catch(() => setFollowedParticipants([]))
    ])
  }

  function refreshCurrentTab() {
    if (tab === 'fantasy') return Promise.resolve()
    if (tab === 'news') return refreshNews()
    if (tab === 'tipsters') return refreshPublicFeed()
    return Promise.all([refreshOwnFeed(), refreshPublicFeed()])
  }

  return (
    <PullToRefresh onRefresh={refreshCurrentTab}>
      <SportHeroBanner sport="explore" />
      <div className="topbar">
        <div className="topbar-row">
          <h1>Leaderboards</h1>
        </div>
        {/* One tab left when the stranger-facing ones are parked - a lone pill filters nothing. */}
        {(SHOW_PUBLIC || SHOW_EXTRAS) && (
        <div className="sport-switcher">
          <button
            className={(tab === 'leaderboard' ? CHIP_PILL_ACTIVE + ' sport-pill active' : CHIP_PILL + ' sport-pill') + ' icon-row'}
            onClick={() => setTab('leaderboard')}
          >
            <TrophyIcon width={14} height={14} /> Leaderboard
          </button>
          {SHOW_PUBLIC && (
            <>
          <button
            className={(tab === 'tipsters' ? CHIP_PILL_ACTIVE + ' sport-pill active' : CHIP_PILL + ' sport-pill') + ' icon-row'}
            onClick={() => setTab('tipsters')}
          >
            <TargetIcon width={14} height={14} /> Tipsters
          </button>
          <button
            className={(tab === 'bookmakers' ? CHIP_PILL_ACTIVE + ' sport-pill active' : CHIP_PILL + ' sport-pill') + ' icon-row'}
            onClick={() => setTab('bookmakers')}
          >
            <BankIcon width={14} height={14} /> Bookmakers
          </button>
            </>
          )}
          {SHOW_EXTRAS && (
            <>
          <button
            className={(tab === 'news' ? CHIP_PILL_ACTIVE + ' sport-pill active' : CHIP_PILL + ' sport-pill') + ' icon-row'}
            onClick={() => setTab('news')}
          >
            <NewsIcon width={14} height={14} /> News
          </button>
          <button className={tab === 'fantasy' ? CHIP_PILL_ACTIVE + ' sport-pill active' : CHIP_PILL + ' sport-pill'} onClick={() => setTab('fantasy')}>
            Fantasy
          </button>
            </>
          )}
        </div>
        )}
      </div>

      {tab === 'leaderboard' && (
        <>
          {trendingPicks.length > 0 && (
            <div className="account-section">
              <h2 className="market-title">
                <span className="icon-row">
                  <FlameIcon /> Trending this week
                </span>
              </h2>
              <div className="trending-row">
                {trendingPicks.map((pick, i) => (
                  <div key={pick.key} className="trending-chip">
                    <span className="trending-chip-rank">{i + 1}</span>
                    <SportIcon sport={pick.sport} size={18} />
                    <div>
                      <div className="trending-chip-pick">{pick.selection}</div>
                      <div className="trending-chip-meta">
                        {pick.event} · {pick.count} backing this
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mode-switcher" role="group" aria-label="Who to rank">
            <button type="button" className={scope === 'everyone' ? 'mode-tab active' : 'mode-tab'} aria-pressed={scope === 'everyone'} onClick={() => setScope('everyone')}>
              Everyone
            </button>
            <button type="button" className={scope === 'mates' ? 'mode-tab active' : 'mode-tab'} aria-pressed={scope === 'mates'} onClick={() => setScope('mates')}>
              My mates
            </button>
          </div>
          <p className="hint">
            {scope === 'everyone'
              ? 'Best bettors on Slipmates, ranked by profit on bets they posted publicly. Tap a name to see their bets.'
              : "Ranked by profit on bets posted in the groups you're in."}{' '}
            Hidden-stake bets don't count.{' '}
            {SHOW_EXTRAS && <Link to="/hall-of-fame">See the all-time Hall of Fame →</Link>}
          </p>

          {leaderboardRows && leaderboardRows.length > 0 && (
            <LeaderboardPodium
              entries={leaderboardRows.slice(0, 3).map((row) => ({
                userId: row.userId,
                name: row.name,
                value: `${row.profit >= 0 ? '+' : ''}£${row.profit.toFixed(2)}`,
                tone: row.profit >= 0 ? 'good' : 'bad'
              }))}
            />
          )}

          <SportChips sports={boardSports} value={sport} onChange={setSport} />
          <div className="mode-switcher">
            {LEADERBOARD_WINDOWS.map((w) => (
              <button
                key={w.key}
                className={leaderboardWindow === w.key ? 'mode-tab active' : 'mode-tab'}
                onClick={() => setLeaderboardWindow(w.key)}
              >
                {w.label}
              </button>
            ))}
          </div>

          {leaderboardRows === null && <div className="loading">Adding it all up…</div>}
          {leaderboardRows && !leaderboardRows.length && (
            <EmptyState
              icon={<TrophyIcon width={26} height={26} />}
              title={sport !== 'all' ? `No ${categoryName(sport)} results yet` : 'Nothing settled yet'}
              subtitle={
                scope === 'everyone'
                  ? `No public ${sport !== 'all' ? categoryName(sport) + ' ' : ''}bets have settled${leaderboardWindow === 'all' ? ' yet' : ' in this window'}. Log one and choose Share with → Everyone to get on the board.`
                  : sport !== 'all'
                  ? `Nobody in your groups has a settled ${categoryName(sport)} bet${leaderboardWindow === 'all' ? '' : ' in this window'}. Log one to take the top spot.`
                  : leaderboardWindow === 'all'
                  ? 'Once bets start getting marked won or lost, the table fills in here. Get your mates in and log a few.'
                  : 'Nothing settled in this window - try All-time.'
              }
              action={
                scope === 'everyone' ? (
                  <button className="btn btn-primary" type="button" onClick={() => quickAdd?.openQuickAdd()}>
                    Log a bet
                  </button>
                ) : leaderboardWindow === 'all' ? (
                  <>
                    <Link className="btn btn-primary" to="/groups">
                      Start a group
                    </Link>
                    <Link className="btn btn-ghost" to="/odds">
                      Find a bet to log
                    </Link>
                  </>
                ) : (
                  <button className="btn btn-secondary" type="button" onClick={() => setLeaderboardWindow('all')}>
                    Show all-time
                  </button>
                )
              }
            />
          )}

          {leaderboardRows && leaderboardRows.length > 0 && (
            <div className="leaderboard-list leaderboard-list-standalone">
              {leaderboardRows.map((row, i) => (
                <div key={row.userId} className={i === 0 ? 'leaderboard-row leaderboard-row-top' : 'leaderboard-row'}>
                  <span className="leaderboard-rank">#{i + 1}</span>
                  <Avatar name={row.name} size={24} />
                  <UserLink id={row.userId} className="leaderboard-name">
                    {row.name}
                  </UserLink>
                  <span className={`leaderboard-pnl ${row.profit >= 0 ? 'tone-good' : 'tone-bad'}`}>
                    {row.profit >= 0 ? '+' : ''}£{row.profit.toFixed(2)}
                  </span>
                  <span className="leaderboard-meta">
                    {row.winRate === null ? '-' : `${row.winRate}% WR`} · {row.roi === null ? '-' : `${row.roi >= 0 ? '+' : ''}${row.roi}% ROI`}
                  </span>
                  {row.userId === user.id && (
                    <ShareLeaderboardButton
                      name={row.name}
                      rank={i + 1}
                      profit={row.profit}
                      winRate={row.winRate}
                      roi={row.roi}
                      windowLabel={LEADERBOARD_WINDOWS.find((w) => w.key === leaderboardWindow)?.label ?? 'All-time'}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'tipsters' && (
        <>
        <SportChips sports={boardSports} value={sport} onChange={setSport} />
        <TipsterLeaderboard rows={tipsterRankings} window={leaderboardWindow} onWindowChange={setLeaderboardWindow} currentUserId={user.id} />
        </>
      )}

      {tab === 'bookmakers' && <BookmakerScoreboard rows={bookmakerRows} />}

      {tab === 'news' && (
        <>
          <p className="hint">Sport headlines worth knowing before you bet - team news, injuries, price moves.</p>

          {followedParticipants && followedParticipants.length > 0 && (
            <div className="mode-switcher">
              <button className={newsFilter === 'all' ? 'mode-tab active' : 'mode-tab'} onClick={() => setNewsFilter('all')}>
                All
              </button>
              <button className={newsFilter === 'mine' ? 'mode-tab active' : 'mode-tab'} onClick={() => setNewsFilter('mine')}>
                My teams
              </button>
            </div>
          )}

          {news === null && <div className="loading">Catching up on the headlines…</div>}
          {news && !news.length && (
            <EmptyState icon={<NewsIcon width={26} height={26} />} title="No headlines right now" subtitle="The feeds didn't return anything - try again shortly." />
          )}
          {news && news.length > 0 && filteredNews && !filteredNews.length && (
            <EmptyState
              icon={<NewsIcon width={26} height={26} />}
              title="Nothing about your teams right now"
              subtitle="None of the latest headlines mention a team or player you follow - switch to All to see everything."
            />
          )}

          {filteredNews && filteredNews.length > 0 && (
            <div className="news-feed-list">
              {filteredNews.map((item, i) => (
                <a key={i} className="news-feed-item" href={item.link} target="_blank" rel="noreferrer">
                  <div className="news-feed-item-top">
                    <span className="news-feed-source">{item.source}</span>
                    {item.pubDate && <span className="news-feed-time">{formatRelativeTime(item.pubDate)}</span>}
                  </div>
                  <div className="news-feed-title">{item.title}</div>
                </a>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'fantasy' && <FplPanel />}
    </PullToRefresh>
  )
}
