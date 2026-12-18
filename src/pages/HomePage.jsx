import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useQuickAdd } from '../context/QuickAddContext.jsx'
import { SHOW_EXTRAS, SHOW_PUBLIC } from '../lib/features.js'
import * as dataStore from '../lib/dataStore.js'
import { computeStreak } from '../utils/trackerStats.js'
import { computeGroupLeaderboard, computeGroupClvLeaderboard } from '../utils/groupLeaderboard.js'
import { withoutHandMarked } from '../utils/resultVerification.js'
import { computeHomeHighlights } from '../utils/homeHighlights.js'
import PublicFeedView from '../components/PublicFeedView.jsx'
import RankTeaser from '../components/RankTeaser.jsx'
import MatesActivity from '../components/MatesActivity.jsx'
import YearRecapCard from '../components/YearRecapCard.jsx'
import SettleNudge from '../components/SettleNudge.jsx'
import { checkAndSettleBets } from '../lib/settlement.js'
import PushPrompt from '../components/PushPrompt.jsx'
import HomeHighlights from '../components/HomeHighlights.jsx'
import HomeInviteNudge from '../components/HomeInviteNudge.jsx'
import GettingStartedChecklist from '../components/GettingStartedChecklist.jsx'
import VideoRecorder from '../components/VideoRecorder.jsx'
import Avatar from '../components/Avatar.jsx'
import { readDraft, describeDraft } from '../lib/slipDraft.js'
import { FlameIcon, SnowflakeIcon, CalendarIcon, VideoIcon } from '../components/icons/Icons.jsx'

// The front door post-login (see App.jsx's HomeRedirect) - Facebook-home-
// feed shaped: a one-line greeting, a single compact strip for glanceable
// signals (streak/rank/highlights - previously five separate hero-sized
// blocks stacked above the feed), a tap-to-post composer bar, then
// straight into the feed itself. Raw P&L/open-bets/recent-activity still
// aren't repeated here - they already live one tap away on Tracker/Alerts.
export default function HomePage() {
  const { user } = useAuth()
  const quickAdd = useQuickAdd()
  // An unfinished slip from earlier (a refresh, a dropped tab), offered where people look for it. Re-read when the Log a bet
  // sheet closes, since saving or discarding clears it.
  const [draft, setDraft] = useState(() => readDraft(user.id))
  const quickAddOpen = quickAdd?.showQuickAdd
  useEffect(() => {
    setDraft(readDraft(user.id))
  }, [quickAddOpen, user.id])
  const [entries, setEntries] = useState(null)
  const [rankTeaser, setRankTeaser] = useState(null)
  const [feedFilter, setFeedFilter] = useState('all')
  const [showRecorder, setShowRecorder] = useState(false)
  const publicFeedViewRef = useRef(null)

  const loadEntries = useCallback(
    () =>
      Promise.all([dataStore.listBetPostsByUser(user.id), dataStore.listManualEntries(user.id)])
        .then(([posted, manual]) => setEntries([...posted, ...manual]))
        .catch(() => setEntries([])),
    [user.id]
  )

  useEffect(() => {
    loadEntries()
  }, [loadEntries])

  // Settling used to run only when Tracker was opened, so a bet whose game had finished said "Pending" on Home
  // until someone visited Tracker. Check on Home too - throttled per device, since it spends free-tier scores
  // credits (and only ever asks about bets whose games should be over: see settleWindow.js).
  useEffect(() => {
    const KEY = 'betmates:lastSettleCheck'
    let last = 0
    try {
      last = Number(sessionStorage.getItem(KEY)) || 0
    } catch {
      /* private mode */
    }
    if (Date.now() - last < 10 * 60 * 1000) return
    try {
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      /* ignore */
    }
    checkAndSettleBets(user.id)
      .then((r) => r?.settled > 0 && loadEntries())
      .catch(() => {})
  }, [user.id, loadEntries])

  // Headlines whichever group the user most recently had a rankable
  // (settled, staked, visible) result in - found by filtering posts already
  // fetched above, so this costs zero extra calls for users with no
  // rankable activity, and a flat 3 (regardless of how many groups they're
  // in) for users who have some. All-time window: this is a passive glance,
  // not the full interactive board (that's Leaderboard.jsx, one tap away).
  useEffect(() => {
    if (!entries) return
    const headline = entries
      .filter((e) => e.groupId && e.stake && !e.stakeHidden && e.settledAt && ['won', 'lost', 'void'].includes(e.status))
      .sort((a, b) => new Date(b.settledAt) - new Date(a.settledAt))[0]
    if (!headline) {
      setRankTeaser(null)
      return
    }
    Promise.all([
      dataStore.getGroup(headline.groupId),
      dataStore.listBetPosts(headline.groupId),
      dataStore.listGroupMembers(headline.groupId)
    ])
      .then(async ([group, allPosts, members]) => {
        // The same rule as the group's own board: results the poster marked by hand don't count towards the rank shown here.
        const posts = withoutHandMarked(allPosts)
        const memberNames = Object.fromEntries(members.map((m) => [m.id, m.displayName]))
        const rows = computeGroupLeaderboard(posts, memberNames, 'all')
        const mine = rows.find((r) => r.userId === user.id)
        // The user's own CLV in this same group, for the badge next to their
        // rank. Best-effort: no recorded closes -> no badge, and it never
        // blocks the rank itself (which is the teaser's whole point).
        const fixtureIds = posts.flatMap((p) => (p.selections ?? []).map((s) => s.eventId)).filter(Boolean)
        const closes = await dataStore.getClosingLines(fixtureIds).catch(() => ({}))
        const myClv = computeGroupClvLeaderboard(posts, memberNames, closes, 'all').find((r) => r.userId === user.id)?.clv ?? null
        setRankTeaser(
          mine && group ? { groupId: group.id, groupName: group.name, rank: mine.rank, totalRanked: rows.length, clv: myClv } : null
        )
      })
      .catch(() => setRankTeaser(null))
  }, [entries, user.id])

  const streak = useMemo(() => (entries ? computeStreak(entries) : { type: null, count: 0 }), [entries])
  const highlights = useMemo(() => (entries ? computeHomeHighlights(entries) : []), [entries])

  const now = new Date()
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  const firstName = user.displayName?.split(' ')[0] ?? 'there'
  // The daily "log a bet" streak (src/utils/dailyStreak.js) - different
  // from `streak` above, which counts consecutive WINS. today's date as a
  // UTC string matches the 'date' column streak_last_logged_date holds.

  return (
    <div className="home-page">
      <h1 className="home-greeting-text">
        {greeting}, {firstName}
      </h1>

      {(streak.count >= 2 || (SHOW_EXTRAS && user.streakCurrentCount >= 1)) && (
        <div className="home-stat-chips">
          {streak.count >= 2 && (
            <span className="chip chip--pill chip--md chip--filled-accent home-stat-chip">
              {streak.type === 'won' ? <FlameIcon /> : <SnowflakeIcon />} {streak.count}-{streak.type === 'won' ? 'win' : 'loss'} streak
            </span>
          )}
          {SHOW_EXTRAS && user.streakCurrentCount >= 1 && (
            <span className="chip chip--pill chip--md chip--filled-accent home-stat-chip">
              <CalendarIcon /> {user.streakCurrentCount}-day streak
            </span>
          )}
        </div>
      )}

      {/* The one thing Home is for, first: logging a bet. It used to sit under five other blocks. */}
      <div className="home-composer-row">
        <button type="button" className="home-composer" onClick={() => quickAdd?.openQuickAdd()}>
          <Avatar name={user.displayName} photoUrl={user.avatarUrl} size={36} />
          <span className="home-composer-placeholder">Log a bet you've placed…</span>
        </button>
        {SHOW_PUBLIC && (
          <button type="button" className="home-record-tip-btn" onClick={() => setShowRecorder(true)} aria-label="Record a tip">
            <VideoIcon />
          </button>
        )}
      </div>

      {draft && (
        <p className="home-draft-link">
          <button type="button" className="link-button" onClick={() => quickAdd?.openQuickAdd(undefined, { resume: true })}>
            Resume your unfinished slip ({describeDraft(draft)})
          </button>
        </p>
      )}

      {entries && entries.length === 0 && (
        <p className="home-composer-hint">Private to you until you choose to share it - your record builds up in the Tracker.</p>
      )}

      <SettleNudge entries={entries} onChanged={loadEntries} />

      {/* One suggestion at a time, in priority order. Each of these hides itself when it has nothing to say,
          and CSS shows only the first one that rendered - they used to stack three-deep for a new user. */}
      <div className="home-nudge-slot">
        {entries && <GettingStartedChecklist user={user} entries={entries} />}
        {entries && <HomeInviteNudge user={user} entryCount={entries.length} />}
        <PushPrompt hasActivity={Boolean(rankTeaser) || (entries?.length ?? 0) > 0} />
      </div>

      <YearRecapCard entries={entries} />

      {rankTeaser && (
        <div className="home-bento">
          <RankTeaser {...rankTeaser} />
        </div>
      )}

      <MatesActivity userId={user.id} />

      {/* Wrapped-style stat cards: nice, but a third thing to read on the screen people open daily.
          They live on in Tracker -> Your insights; Home shows them only with the extras switch on. */}
      {SHOW_EXTRAS && highlights.length > 0 && (
        <div className="home-bento">
          <HomeHighlights highlights={highlights} />
        </div>
      )}

      {SHOW_PUBLIC && (
        <>
      <div className="mode-switcher">
        <button className={feedFilter === 'all' ? 'mode-tab active' : 'mode-tab'} onClick={() => setFeedFilter('all')}>
          All
        </button>
        <button className={feedFilter === 'following' ? 'mode-tab active' : 'mode-tab'} onClick={() => setFeedFilter('following')}>
          Following
        </button>
      </div>

      <PublicFeedView ref={publicFeedViewRef} filter={feedFilter} />
        </>
      )}

      {SHOW_PUBLIC && showRecorder && (
        <VideoRecorder
          onClose={() => setShowRecorder(false)}
          onPosted={() => {
            setShowRecorder(false)
            publicFeedViewRef.current?.refresh()
          }}
        />
      )}
    </div>
  )
}
