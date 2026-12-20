import { useEffect, useRef, useState } from 'react'
import { MONETISATION_ENABLED, SHOW_EXTRAS } from '../lib/features.js'
import { upcomingTemplates } from '../lib/eventTemplates.js'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import BetCard from '../components/BetCard.jsx'
import VideoCard from '../components/VideoCard.jsx'
import Leaderboard from '../components/Leaderboard.jsx'
import GroupTournamentSection from '../components/GroupTournamentSection.jsx'
import GroupRecapCard from '../components/GroupRecapCard.jsx'
import PickemLeaderboard from '../components/PickemLeaderboard.jsx'
import TablePredictorPanel from '../components/TablePredictorPanel.jsx'
import Avatar from '../components/Avatar.jsx'
import UserLink from '../components/UserLink.jsx'
import GoProSheet from '../components/GoProSheet.jsx'
import SportChips from '../components/SportChips.jsx'
import ReferralTierBadge from '../components/ReferralTierBadge.jsx'
import EmptyState from '../components/EmptyState.jsx'
import GroupColdStart from '../components/GroupColdStart.jsx'
import WinnerOfTheWeek from '../components/WinnerOfTheWeek.jsx'
import PushPrompt from '../components/PushPrompt.jsx'
import { BETS_CHANGED_EVENT } from '../lib/betEvents.js'
import { memberActivity, activityLabel, quietMembers, nudgeText } from '../utils/memberActivity.js'
import GroupConsensusCard from '../components/GroupConsensusCard.jsx'
import { computeGroupConsensus } from '../utils/groupConsensus.js'
import { shareOrCopy, groupInviteUrl, whatsappUrl } from '../lib/share.js'
import { notifyGroup } from '../lib/notify.js'
import { useAsyncAction } from '../lib/useAsyncAction.js'
import PullToRefresh from '../components/PullToRefresh.jsx'
import SportHeroBanner from '../components/SportHeroBanner.jsx'
import CollapsibleSection from '../components/CollapsibleSection.jsx'
import { startConnectOnboarding } from '../api/groupBillingClient.js'
import { computeGroupEarnings } from '../utils/groupEarnings.js'
import { groupSubscribersToCsv, downloadCsv } from '../lib/csvExport.js'
import { CommentIcon, PencilIcon } from '../components/icons/Icons.jsx'
import FirstInviteCard from '../components/FirstInviteCard.jsx'
import GroupInviteActions from '../components/GroupInviteActions.jsx'
import { isDemoMode } from '../lib/demoMode.js'
import { scrollBelowPinned } from '../lib/scrollBelowPinned.js'
import { useToast } from '../context/ToastContext.jsx'
import { rememberLastGroup } from '../lib/lastGroup.js'
import { withoutHandMarked, handMarkedCount } from '../utils/resultVerification.js'
import { toSquareLogo } from '../lib/squareImage.js'

const EXTRAS_EXPANDED_KEY = 'betmates:groupExtrasExpanded'
// The per-group "Later" on the invite prompt.
const firstInviteKey = (groupId) => `slipmates:firstInviteDismissed:${groupId}`

export default function GroupFeedPage() {
  const { id } = useParams()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [group, setGroup] = useState(null)
  const [posts, setPosts] = useState(null)
  // Server-recorded closing lines, same fetch TrackerPage.jsx/
  // InsightsPage.jsx already do per-user, scoped here to the whole group's
  // posts so Leaderboard.jsx can rank members by CLV, not just profit.
  const [closes, setCloses] = useState({})
  const [items, setItems] = useState(null) // bets + shared videos, merged and sorted
  const [members, setMembers] = useState([])
  const [memberNames, setMemberNames] = useState({})
  const [memberAvatars, setMemberAvatars] = useState({})
  const [referralCounts, setReferralCounts] = useState({})
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('feed')
  const [messages, setMessages] = useState(null)
  const [messageBody, setMessageBody] = useState('')
  const [sending, setSending] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [shareStatus, setShareStatus] = useState(null)
  const [renaming, setRenaming] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [savingDiscoverable, setSavingDiscoverable] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const [priceInput, setPriceInput] = useState('')
  const [savingPrice, setSavingPrice] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState(null)
  const [subscribers, setSubscribers] = useState(null)
  const [showGoPro, setShowGoPro] = useState(false)
  // 'all' or a sport key - narrows the feed to e.g. just the UFC bets
  const [feedSport, setFeedSport] = useState('all')
  // Recap/Leaderboard/Pick'em/Tournament - collapsed by
  // default so the feed itself (why you're actually here) is the first
  // thing you see, not five stacked widgets above it. Remembered per
  // browser once opened, same idea as AccountPage's own group-expansion
  // memory, not per-group - it's a "do I want to see this stuff" habit,
  // not something that varies group to group.
  const [extrasOpen, setExtrasOpen] = useState(() => localStorage.getItem(EXTRAS_EXPANDED_KEY) !== '0') // open unless the user closed it: the leaderboard IS the product
  const runAsync = useAsyncAction()
  // The boards (winner of the week, recap, leaderboard) count results the system checked. Ones a poster marked by hand are left
  // out unless the group chooses otherwise - the whole point of a leaderboard is that nobody wrote their own result.
  const [includeHandMarked, setIncludeHandMarked] = useState(false)
  const [firstInviteDismissed, setFirstInviteDismissed] = useState(() => {
    try {
      return localStorage.getItem(firstInviteKey(id)) === '1'
    } catch {
      return false
    }
  })
  // GroupsHomePage navigates here with { justCreated: true } so the invite step is the first thing the creator sees.
  const [justCreated, setJustCreated] = useState(() => Boolean(location.state?.justCreated))

  // Remember the group so opening the app lands back here.
  useEffect(() => {
    if (group) rememberLastGroup(id)
  }, [group, id])

  function dismissFirstInvite() {
    setFirstInviteDismissed(true)
    try {
      localStorage.setItem(firstInviteKey(id), '1')
    } catch {
      /* ignore */
    }
  }

  // The Winner of the Week card: open the Recap section if it was closed, show this week's standings, and scroll to them.
  const [standingsFocus, setStandingsFocus] = useState(null)
  function openStandings(timeWindow = 'week') {
    setExtrasOpen(true)
    localStorage.setItem(EXTRAS_EXPANDED_KEY, '1')
    setStandingsFocus((f) => ({ token: (f?.token ?? 0) + 1, window: timeWindow }))
  }
  // Arriving from a link that asks for the board (Home's rank teaser: ?board=all): open it once the posts are in, then
  // drop the parameter so a refresh or back-navigation doesn't re-trigger it.
  const boardParam = searchParams.get('board')
  useEffect(() => {
    if (!boardParam || !posts) return
    if (['all', 'week', 'month'].includes(boardParam) && posts.length > 0) openStandings(boardParam)
    setSearchParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per arrival; openStandings only sets state
  }, [boardParam, posts])
  // Arriving from a link to one slip (Home's "Your mates' latest": ?bet=ID): scroll to that card and flash it, so it isn't a hunt.
  // The sport filter is cleared first in case it would hide the card.
  const betParam = searchParams.get('bet')
  const betJob = useRef({ handled: null, poll: null, flash: null })
  useEffect(() => {
    if (!betParam || !posts || betJob.current.handled === betParam) return
    betJob.current.handled = betParam
    setFeedSport('all')
    setSearchParams({}, { replace: true }) // drop the parameter so a refresh or Back doesn't re-trigger it
    // The card may not be on the page for a moment (the feed renders after the posts arrive): look a few times. This runs on
    // its own timer, not tied to this effect, because removing the parameter above re-runs the effect.
    let tries = 0
    betJob.current.poll = setInterval(() => {
      const el = document.getElementById(`bet-${betParam}`)
      if (!el && ++tries < 20) return
      clearInterval(betJob.current.poll)
      if (!el) return
      scrollBelowPinned(el)
      el.classList.add('bet-card--flash')
      betJob.current.flash = setTimeout(() => el.classList.remove('bet-card--flash'), 2600)
    }, 100)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per arrival
  }, [betParam, posts])
  useEffect(() => {
    const job = betJob.current
    return () => {
      clearInterval(job.poll)
      clearTimeout(job.flash)
    }
  }, [])
  useEffect(() => {
    if (!standingsFocus) return
    // After the section has rendered (it may have just been opened).
    const t = setTimeout(() => scrollBelowPinned(document.getElementById('group-standings')), 60)
    return () => clearTimeout(t)
  }, [standingsFocus])

  function toggleExtras() {
    setExtrasOpen((open) => {
      const next = !open
      localStorage.setItem(EXTRAS_EXPANDED_KEY, next ? '1' : '0')
      return next
    })
  }

  function refresh() {
    return Promise.all([dataStore.getGroup(id), dataStore.listBetPosts(id), dataStore.listGroupMembers(id), dataStore.listSharedInGroup(id)])
      .then(([g, betPosts, groupMembers, videos]) => {
        setGroup(g)
        setPosts(betPosts)
        setMembers(groupMembers)
        setMemberNames(Object.fromEntries(groupMembers.map((m) => [m.id, m.displayName])))
        setMemberAvatars(Object.fromEntries(groupMembers.map((m) => [m.id, m.avatarUrl])))
        setReferralCounts(Object.fromEntries(groupMembers.map((m) => [m.id, m.referralCount])))
        const merged = [
          ...betPosts.map((p) => ({ kind: 'bet', sortAt: p.createdAt, data: p })),
          ...videos.map((v) => ({ kind: 'video', sortAt: v.sharedAt, data: v }))
        ].sort((a, b) => new Date(b.sortAt) - new Date(a.sortAt))
        setItems(merged)
        const fixtureIds = betPosts.flatMap((p) => (p.selections ?? []).map((s) => s.eventId)).filter(Boolean)
        dataStore.getClosingLines(fixtureIds).then(setCloses).catch(() => {})
      })
      .catch((err) => setError(err.message))
  }

  useEffect(() => {
    // Reset the chat on a group change: the chat loader below only fetches
    // when messages === null, so without this an in-place /groups/A -> /groups/B
    // switch (component stays mounted) would keep showing group A's chat while
    // the resubscribed socket appends group B's live messages onto it. posts/
    // items don't need this - refresh() refetches them unconditionally here.
    setMessages(null)
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset + refetch on a group change (see the reset comment above); refresh is recreated each render
  }, [id])

  // A bet just posted from the global + sheet while this page is already showing: reload.
  useEffect(() => {
    const onChanged = () => refresh()
    window.addEventListener(BETS_CHANGED_EVENT, onChanged)
    return () => window.removeEventListener(BETS_CHANGED_EVENT, onChanged)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh is recreated each render; rebinding on group change is enough
  }, [id])

  function refreshCurrentTab() {
    if (tab === 'chat') return dataStore.listGroupMessages(id).then(setMessages)
    return refresh()
  }

  async function handleLeave() {
    if (!window.confirm(`Leave "${group?.name ?? 'this group'}"? You can rejoin later with the invite code.`)) return
    setLeaving(true)
    try {
      await dataStore.leaveGroup(id, user.id)
      navigate('/groups')
    } catch (err) {
      setError(err.message)
      setLeaving(false)
    }
  }

  const isCreator = group?.createdBy === user.id

  // The admin's group logo: cropped to a small square in the browser, then stored on the group (dataStore.setGroupAvatar).
  const [logoBusy, setLogoBusy] = useState(false)
  const [logoError, setLogoError] = useState(null)
  async function handleLogoChange(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // lets picking the same file again re-fire onChange
    if (!file) return
    setLogoBusy(true)
    setLogoError(null)
    try {
      setGroup(await dataStore.setGroupAvatar(id, user.id, await toSquareLogo(file)))
    } catch (err) {
      setLogoError(err.message)
    } finally {
      setLogoBusy(false)
    }
  }
  async function handleLogoRemove() {
    setLogoBusy(true)
    setLogoError(null)
    try {
      setGroup(await dataStore.setGroupAvatar(id, user.id, null))
    } catch (err) {
      setLogoError(err.message)
    } finally {
      setLogoBusy(false)
    }
  }

  useEffect(() => {
    if (isCreator && group?.priceAmount) dataStore.listGroupSubscribers(id).then(setSubscribers)
  }, [isCreator, group?.priceAmount, id])

  useEffect(() => {
    if (group?.priceAmount) setPriceInput(String(group.priceAmount))
  }, [group?.priceAmount])

  async function handleConnectPayouts() {
    setConnecting(true)
    setConnectError(null)
    const accessToken = await dataStore.getAccessToken()
    const res = await startConnectOnboarding({ accessToken, groupId: id })
    if (res.url) {
      window.location.href = res.url
      return
    }
    setConnecting(false)
    setConnectError(res.configured === false ? "Payouts aren't set up yet - check back soon." : res.error || 'Something went wrong - try again.')
  }

  function handleExportSubscribers() {
    const date = new Date().toISOString().slice(0, 10)
    downloadCsv(`slipmates-${group.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-subscribers-${date}.csv`, groupSubscribersToCsv(subscribers))
  }

  async function handleSavePrice(e) {
    e.preventDefault()
    const trimmed = priceInput.trim()
    const amount = trimmed ? Number(trimmed) : null
    if (trimmed && (!Number.isFinite(amount) || amount <= 0)) return
    setSavingPrice(true)
    try {
      setGroup(await dataStore.setGroupPrice(id, amount))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingPrice(false)
    }
  }

  function startRename() {
    setNameInput(group.name)
    setRenaming(true)
  }

  async function handleRename(e) {
    e.preventDefault()
    const name = nameInput.trim()
    if (!name || name === group.name) {
      setRenaming(false)
      return
    }
    setSavingName(true)
    try {
      setGroup(await dataStore.renameGroup(id, name))
      setRenaming(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingName(false)
    }
  }

  async function handleToggleDiscoverable(e) {
    const nextValue = e.target.checked
    setSavingDiscoverable(true)
    try {
      setGroup(await dataStore.setGroupDiscoverable(id, nextValue))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingDiscoverable(false)
    }
  }

  async function handleRemoveMember(memberId, displayName) {
    if (!window.confirm(`Remove ${displayName} from "${group.name}"?`)) return
    setRemovingId(memberId)
    try {
      await dataStore.removeGroupMember(id, memberId, user.id)
      setMembers((ms) => ms.filter((m) => m.id !== memberId))
    } catch (err) {
      setError(err.message)
    } finally {
      setRemovingId(null)
    }
  }

  // Who's been logging (Members tab): per-person label, plus who to nudge. Cheap - one pass over this group's posts.
  const activityRows = memberActivity(posts ?? [], members)
  const activityByMember = Object.fromEntries(activityRows.map((r) => [r.id, r]))
  const quiet = quietMembers(activityRows, user.id)

  async function handleShareInvite() {
    // The demo group only exists in this browser, so a link to it would open the plain homepage for whoever got it.
    if (isDemoMode) {
      showToast("This is a demo group - create a free account to invite your real mates")
      return
    }
    let result
    const ok = await runAsync(async () => {
      result = await shareOrCopy({
        title: `Join "${group.name}" on Slipmates`,
        text: `Join my group "${group.name}" on Slipmates - see who's the best bettor in our group.`,
        url: groupInviteUrl(group.inviteCode)
      })
    }, "Couldn't share that - try again")
    if (!ok) return
    setShareStatus(result === 'copied' ? 'Link copied' : null)
    if (result === 'copied') {
      showToast('Invite link copied - send it to your mates')
      setTimeout(() => setShareStatus(null), 2000)
    }
  }

  useEffect(() => {
    if (tab === 'chat' && messages === null) {
      dataStore.listGroupMessages(id).then(setMessages)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads the group chat once when the chat tab is first opened; the messages===null guard is the gate
  }, [tab, id])

  useEffect(() => {
    if (tab !== 'chat') return
    return dataStore.subscribeGroupMessages(id, (message) => {
      setMessages((m) => (m && m.some((x) => x.id === message.id) ? m : [...(m ?? []), message]))
    })
  }, [tab, id])

  // Feed tab has no per-item live-merge path (Leaderboard/GroupRecapCard/
  // PickemLeaderboard all need a full recompute anyway) - a new bet post
  // just re-runs the same refresh() pull-to-refresh already uses, which
  // also means the poster's own echoed INSERT is a no-op re-render rather
  // than something that needs deduping.
  useEffect(() => {
    if (tab !== 'feed') return
    return dataStore.subscribeGroupFeed(id, () => {
      refresh()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, id])

  async function handleSend(e) {
    e.preventDefault()
    const body = messageBody.trim()
    if (!body) return
    setSending(true)
    let message
    const ok = await runAsync(async () => {
      message = await dataStore.sendGroupMessage(id, user.id, body)
    }, "Couldn't send that message - try again")
    setSending(false)
    if (!ok) return
    // Dedup by id like the realtime subscription above: the insert echoes back
    // over the socket, and if it beats this response the message is already in
    // state - an unconditional append would render it twice.
    setMessages((m) => (m && m.some((x) => x.id === message.id) ? m : [...(m ?? []), message]))
    setMessageBody('')
    // Gated on 'groupChat' (opt-out, defaults on) rather than sent
    // unconditionally like DirectMessagePage's notifyFriend - a group chat
    // can get busy with several people talking at once, unlike a 1:1 DM.
    notifyGroup(
      id,
      {
        title: `${user.displayName} messaged in ${group?.name ?? 'the group'}`,
        body,
        url: `/groups/${id}`
      },
      user.id,
      'groupChat'
    )
  }


  // The feed, narrowed by the sport chips, split so the latest few slips can sit above the recap and the rest below it.
  const FEED_LATEST_COUNT = 3
  const handMarked = handMarkedCount(posts)
  const boardPosts = includeHandMarked ? posts : posts && withoutHandMarked(posts)
  const visibleFeed = (items ?? []).filter((item) => feedSport === 'all' || (item.kind === 'bet' && item.data.sport === feedSport))
  const latestFeed = visibleFeed.slice(0, FEED_LATEST_COUNT)
  const restFeed = visibleFeed.slice(FEED_LATEST_COUNT)
  const renderFeedItem = (item) =>
    item.kind === 'bet' ? (
      <BetCard key={`bet-${item.data.id}`} post={item.data} memberNames={memberNames} memberAvatars={memberAvatars} onChanged={refresh} />
    ) : (
      <VideoCard key={`video-${item.data.id}-${item.data.sharedAt}`} post={item.data} />
    )
  return (
    <PullToRefresh onRefresh={refreshCurrentTab}>
      <SportHeroBanner sport="group" />
      <div className="topbar">
        <Link to="/groups" className="back">
          &larr; Groups
        </Link>
        <div className="group-title">
          {group &&
            (isCreator ? (
              <label className="avatar-upload" title="Change group logo">
                <Avatar name={group.name} photoUrl={group.avatarUrl} size={48} />
                <span className="avatar-upload-badge" aria-hidden="true">
                  {logoBusy ? '…' : <PencilIcon width={11} height={11} />}
                </span>
                <input type="file" accept="image/*" onChange={handleLogoChange} disabled={logoBusy} aria-label="Change group logo" hidden />
              </label>
            ) : (
              <Avatar name={group.name} photoUrl={group.avatarUrl} size={48} />
            ))}
          <h1>{group?.name ?? 'Group'}</h1>
          {/* Always one tap away. The code itself is in the Members tab: opening the group should show what your mates
              posted, not a code you only need once. */}
          {group && (
            <button className="btn btn-primary btn-small group-invite-btn" type="button" onClick={handleShareInvite}>
              Invite mates
            </button>
          )}
        </div>
        <div className="mode-switcher">
          <button className={tab === 'feed' ? 'mode-tab active' : 'mode-tab'} onClick={() => setTab('feed')}>
            Feed
          </button>
          <button className={tab === 'chat' ? 'mode-tab active' : 'mode-tab'} onClick={() => setTab('chat')}>
            Chat
          </button>
          <button className={tab === 'members' ? 'mode-tab active' : 'mode-tab'} onClick={() => setTab('members')}>
            Members
          </button>
          {SHOW_EXTRAS && (
            <button className={tab === 'predictor' ? 'mode-tab active' : 'mode-tab'} onClick={() => setTab('predictor')}>
              Predictor
            </button>
          )}
          {isCreator && (
            <button className={tab === 'settings' ? 'mode-tab active' : 'mode-tab'} onClick={() => setTab('settings')}>
              Settings
            </button>
          )}
        </div>
      </div>

      {tab === 'feed' && (
        <>
          {error && <div className="error">Hmm, couldn't load this group: {error}</div>}
          {!error && items === null && <div className="loading">Catching up on the feed…</div>}

          {justCreated && group && (
            <section className="first-invite group-created-invite" aria-label="Invite mates to your new group">
              <p className="first-invite-title">Group created - invite your mates</p>
              <p className="first-invite-body">
                A group of one has nothing to rank. Send the invite now so they land straight in "{group.name}" after they sign up.
              </p>
              <GroupInviteActions group={group} />
              <button type="button" className="btn btn-ghost" onClick={() => setJustCreated(false)}>
                I'll invite them later
              </button>
            </section>
          )}

          {group && <PushPrompt hasActivity />}

          {isCreator && members.length <= 1 && items && items.length > 0 && !firstInviteDismissed && !justCreated && (
            <FirstInviteCard group={group} onDismiss={dismissFirstInvite} />
          )}

          {boardPosts && boardPosts.length > 0 && <WinnerOfTheWeek posts={boardPosts} memberNames={memberNames} currentUserId={user.id} onOpenStandings={() => openStandings('week')} />}

          {/* Winner of the Week first, then the latest slips - the actual bets are what people open the group for - and
              only then the longer recap/leaderboard below, with the rest of the feed after it. */}
          {posts && (
            <SportChips
              sports={[...new Set(posts.map((p) => p.sport).filter(Boolean))]}
              value={feedSport}
              onChange={setFeedSport}
            />
          )}

          {latestFeed.length > 0 && <div className="bet-feed">{latestFeed.map(renderFeedItem)}</div>}

          {/* The empty-group prompt comes first: the one thing a new group needs is a mate, not a tournament picker. */}
          {items && !items.length && (
            <GroupColdStart
              group={group}
              memberCount={members.length}
              onInvite={handleShareInvite}
              shareStatus={shareStatus}
              hideInvite={justCreated}
            />
          )}

          {/* Empty groups skip this box (nothing to recap) - unless a themed contest is on offer, which is the
              moment the creator wants to start one, before any bets exist. */}
          {posts && (posts.length > 0 || (isCreator && members.length > 1 && upcomingTemplates().length > 0)) && (
            <CollapsibleSection title="Recap, leaderboard & more" open={extrasOpen} onToggle={toggleExtras}>
              {posts.length > 0 && (
                <>
                  {handMarked > 0 && (
                    <p className="hand-marked-note" role="status">
                      {includeHandMarked
                        ? `Counting ${handMarked} hand-marked ${handMarked === 1 ? 'result' : 'results'} too.`
                        : `Counting results we checked. ${handMarked} hand-marked ${handMarked === 1 ? 'result is' : 'results are'} left out.`}{' '}
                      <button type="button" className="link-button" onClick={() => setIncludeHandMarked((v) => !v)}>
                        {includeHandMarked ? 'Checked results only' : 'Include them'}
                      </button>
                    </p>
                  )}
                  {!includeHandMarked && !(boardPosts ?? []).some((p) => p.status && p.status !== 'open') && (
                    <p className="hand-marked-note" role="status">
                      Standings fill in once a game you picked from the list has finished. When you log a slip, pick the game rather than typing it, so it counts.
                    </p>
                  )}
                  <GroupRecapCard posts={boardPosts} memberNames={memberNames} />
                  <Leaderboard
                    posts={boardPosts}
                    memberNames={memberNames}
                    currentUserId={user.id}
                    closes={closes}
                    groupId={id}
                    referralCounts={referralCounts}
                    focus={standingsFocus}
                  />
                  <PickemLeaderboard posts={boardPosts} memberNames={memberNames} />
                </>
              )}
              {/* Unlike the four above, a tournament doesn't need any bets
                  posted yet to start - it scores whatever comes in during its
                  own window - so this stays reachable even for a brand new,
                  still-empty group (matches its original, looser gate). */}
              <GroupTournamentSection
                groupId={id}
                groupName={group?.name ?? 'the group'}
                posts={boardPosts}
                memberNames={memberNames}
                currentUserId={user.id}
                isCreator={isCreator}
              />
            </CollapsibleSection>
          )}

          {items && items.length > 0 && (
            <GroupConsensusCard picks={computeGroupConsensus(posts ?? [])} currentUserId={user.id} />
          )}

          {restFeed.length > 0 && <div className="bet-feed">{restFeed.map(renderFeedItem)}</div>}
        </>
      )}

      {tab === 'chat' && (
        <div className="group-chat">
          {messages === null && <div className="loading">Catching up on the chat…</div>}
          {messages && !messages.length && (
            <EmptyState icon={<CommentIcon width={26} height={26} />} title="No messages yet" subtitle="Say something to get the chat going." />
          )}
          {messages && messages.length > 0 && (
            <div className="chat-messages">
              {messages.map((m) => {
                const mine = m.userId === user.id
                return (
                  <div key={m.id} className={mine ? 'chat-message chat-message-mine' : 'chat-message'}>
                    {!mine && <Avatar name={memberNames[m.userId] ?? 'Someone'} size={26} />}
                    <div className="chat-bubble">
                      {!mine && (
                        <div className="chat-author">
                          <UserLink id={m.userId} displayName={memberNames[m.userId] ?? 'Someone'} />
                        </div>
                      )}
                      <div>{m.body}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <form className="chat-input-row" onSubmit={handleSend}>
            <input
              placeholder="Message the group…"
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              maxLength={500}
            />
            <button className="btn btn-primary btn-small" type="submit" disabled={sending || !messageBody.trim()}>
              Send
            </button>
          </form>
        </div>
      )}

      {tab === 'members' && (
        <div>
          {/* Not in the demo: its code (DEMOGP) isn't a real one, so telling people to share it would be a dead end. */}
          {group && !isDemoMode && (
            <p className="hint">
              Invite code <span className="group-invite-code">{group.inviteCode}</span> - friends can type it in, or send the link with Invite
              mates.
            </p>
          )}
          <div className="manage-list">
            {members.map((m) => (
              <div key={m.id} className="manage-list-row">
                <span className="fixture-team">
                  <Avatar name={m.displayName} size={26} />
                  {m.id === user.id ? (
                    <span>
                      {m.displayName} (you)
                      <ReferralTierBadge count={m.referralCount} />
                    </span>
                  ) : (
                    <UserLink id={m.id} displayName={m.displayName}>
                      <span>
                        {m.displayName}
                        <ReferralTierBadge count={m.referralCount} />
                      </span>
                    </UserLink>
                  )}
                  {activityByMember[m.id] && <span className="member-activity">{activityLabel(activityByMember[m.id])}</span>}
                </span>
                {isCreator && !isDemoMode && m.id !== user.id && (
                  <button
                    className="link-button members-remove"
                    onClick={() => handleRemoveMember(m.id, m.displayName)}
                    disabled={removingId === m.id}
                  >
                    {removingId === m.id ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </div>
            ))}
          </div>

          {isCreator && quiet.length > 0 && (
            <p className="members-nudge">
              <a
                href={whatsappUrl(nudgeText(group?.name ?? 'Our group', quiet, group ? groupInviteUrl(group.inviteCode) : ''))}
                target="_blank"
                rel="noreferrer"
              >
                Nudge {quiet.length === 1 ? quiet[0].name : `${quiet.length} quiet mates`} on WhatsApp
              </a>
            </p>
          )}

          {/* Inviting lives in one place: the "Invite mates" button at the top of the group. */}
          <button className="link-button members-leave" onClick={handleLeave} disabled={leaving}>
            {leaving ? 'Leaving…' : 'Leave group'}
          </button>
        </div>
      )}

      {tab === 'settings' && isCreator && (
        <div>
          <div className="group-actions group-logo-actions">
            <Avatar name={group?.name ?? 'Group'} photoUrl={group?.avatarUrl} size={40} />
            <label className="btn btn-secondary btn-small">
              {logoBusy ? 'Saving…' : group?.avatarUrl ? 'Change logo' : 'Add a logo'}
              <input type="file" accept="image/*" onChange={handleLogoChange} disabled={logoBusy} hidden />
            </label>
            {group?.avatarUrl && (
              <button type="button" className="btn btn-ghost btn-small" onClick={handleLogoRemove} disabled={logoBusy}>
                Remove logo
              </button>
            )}
          </div>
          {logoError && <div className="auth-error">{logoError}</div>}
          <div className="group-actions">
            {renaming ? (
              <form className="chat-input-row" onSubmit={handleRename}>
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={60}
                  autoFocus /* eslint-disable-line jsx-a11y/no-autofocus -- deliberate: focus the group-name field when the inline rename form opens */
                />
                <button className="btn btn-primary btn-small" type="submit" disabled={savingName || !nameInput.trim()}>
                  Save
                </button>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => setRenaming(false)}>
                  Cancel
                </button>
              </form>
            ) : (
              <button className="btn btn-secondary btn-small" onClick={startRename}>
                Rename group
              </button>
            )}
          </div>

          <label className="filter-toggle">
            <input
              type="checkbox"
              checked={group?.isDiscoverable ?? false}
              onChange={handleToggleDiscoverable}
              disabled={savingDiscoverable}
            />
            <span>List this group publicly in Discover</span>
          </label>

          <div className="group-billing-panel">
            {group?.stripeConnectChargesEnabled && group?.priceAmount ? (
              <>
                <p className="hint">£{Number(group.priceAmount).toFixed(2)}/month</p>
                {subscribers !== null &&
                  (() => {
                    const { grossMrr, netMrr } = computeGroupEarnings(subscribers.length, group.priceAmount)
                    return (
                      <>
                        <h2 className="market-title">Earnings</h2>
                        <div className="stat-tiles">
                          <div className="stat-tile">
                            <div className="stat-tile-value">{subscribers.length}</div>
                            <div className="stat-tile-label">Paying members</div>
                          </div>
                          <div className="stat-tile">
                            <div className="stat-tile-value">£{grossMrr.toFixed(2)}</div>
                            <div className="stat-tile-label">Gross revenue</div>
                          </div>
                          <div className="stat-tile">
                            <div className="stat-tile-value">£{netMrr.toFixed(2)}</div>
                            <div className="stat-tile-label">Your est. earnings</div>
                          </div>
                        </div>
                        <p className="hint">After Slipmates' 10% fee - excludes Stripe's own processing fee.</p>
                        {subscribers.length > 0 && (
                          <>
                            <div className="manage-list">
                              {subscribers.map((s) => (
                                <div key={s.id} className="manage-list-row">
                                  <span>{s.displayName}</span>
                                </div>
                              ))}
                            </div>
                            <button className="btn btn-ghost btn-small" onClick={handleExportSubscribers}>
                              Export as CSV
                            </button>
                          </>
                        )}
                      </>
                    )
                  })()}
              </>
            ) : (
              MONETISATION_ENABLED && (
                <button className="btn btn-secondary btn-small" onClick={() => setShowGoPro(true)}>
                  Turn this into a paid group
                </button>
              )
            )}
          </div>

          {showGoPro && (
            <GoProSheet
              group={group}
              user={user}
              onClose={() => setShowGoPro(false)}
              priceInput={priceInput}
              setPriceInput={setPriceInput}
              savingPrice={savingPrice}
              handleSavePrice={handleSavePrice}
              connecting={connecting}
              connectError={connectError}
              handleConnectPayouts={handleConnectPayouts}
            />
          )}
        </div>
      )}

      {tab === 'predictor' && <TablePredictorPanel groupId={id} userId={user.id} memberNames={memberNames} />}
    </PullToRefresh>
  )
}
