import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useActivity } from '../context/ActivityContext.jsx'
import { useBetSlip } from '../context/BetSlipContext.jsx'
import { useEscapeKey } from '../lib/useEscapeKey.js'
import { useDelayedClose } from '../lib/useDelayedClose.js'
import { HomeIcon, SocialIcon, TrackerIcon, AccountIcon, PlusIcon, MoreIcon } from './icons/NavIcons.jsx'
import { FlameIcon } from './icons/Icons.jsx'
import { OPEN_MORE_EVENT } from './MoreMenu.jsx'
import { backdropDismissProps } from '../lib/sheetDismiss.js'

// Home / Mates / + / Tracker / More - two slots either side of the + so the bar is balanced. "You" lives in the
// header (the avatar, AppHeader.jsx) on a phone and stays a sidebar row on desktop, where there's room. Alerts moved
// to the notification bell in AppHeader.jsx. Tracker used to have no nav slot at all (only a teaser
// link buried in Account) despite being the app's core "how am I doing"
// view, so it takes the slot Discover previously held; Discover moved to
// MoreMenu.jsx as a top-level item instead, one tap away either way.
const LEFT_TABS = [
  { to: '/dashboard', label: 'Home', Icon: HomeIcon },
  { to: '/groups', label: 'Mates', Icon: SocialIcon }
]
// The group is the product, so the bar is your group (Mates), your record (Tracker) and the +; the public leaderboards
// ("Ranks"), Odds and the rest moved into More, which now has its own slot here so it isn't only at the top of the screen.
const RIGHT_TABS = [{ to: '/tracker', label: 'Tracker', Icon: TrackerIcon }]
// Shown only in the desktop sidebar (CSS): on a phone the header avatar is the way into Account.
const DESKTOP_ONLY_TABS = [{ to: '/account', label: 'You', Icon: AccountIcon, desktopOnly: true }]

function renderTab(tab, hasNewActivity, hasUnseenMessages, showStreak, streak, pathname) {
  // Mates now covers two destinations (see MatesSwitcher.jsx) - /groups and
  // /friends - but they share this one nav slot rather than each getting
  // their own icon, so the active check widens to match both. NavLink's own
  // isActive already covers /groups and everything under it (including
  // /groups/discover) via its default prefix match; only /friends needs
  // adding by hand.
  const extraActive = tab.to === '/groups' && pathname === '/friends'
  return (
    <NavLink
      key={tab.to}
      to={tab.to}
      className={({ isActive }) => `bottom-nav-item${isActive || extraActive ? ' active' : ''}${tab.desktopOnly ? ' bottom-nav-item--desktop-only' : ''}`}
    >
      <span className="bottom-nav-icon">
        <tab.Icon />
        {tab.to === '/groups' && (hasNewActivity || hasUnseenMessages) && <span className="bottom-nav-dot" />}
      </span>
      <span className="bottom-nav-label">
        {tab.label}
        {tab.to === '/groups' && showStreak && (
          <span className="bottom-nav-streak icon-row">
            <FlameIcon width={11} height={11} />
            {streak.count}
          </span>
        )}
      </span>
    </NavLink>
  )
}

// The "+" FAB used to open ManualEntrySheet directly, but that's only one
// of two things someone taps it for - logging a bet they already placed on
// a bookmaker, or posting a prediction/tip before a game starts. Rather
// than build a third composer, this chooser just routes to the two flows
// that already exist: onAddClick (ManualEntrySheet, via QuickAddContext,
// unchanged) and BetSlipContext's own openSheet (BetBuilderSheet, opened
// pick-less - the same entry point HomePage's composer bar already uses).
function AddChooserSheet({ onClose, onLogBet, onScanSlip, onPostPrediction }) {
  const { closing, requestClose } = useDelayedClose(onClose)
  useEscapeKey(requestClose)

  return (
    <div className={`sheet-backdrop${closing ? ' closing' : ''}`} {...backdropDismissProps(requestClose)}>
      <div className={`sheet${closing ? ' closing' : ''}`}>
        <div className="sheet-handle" />
        <h2 className="sheet-title">What are you adding?</h2>
        <div className="sheet-actions">
          <button type="button" className="btn btn-primary" onClick={onPostPrediction}>
            Post a prediction
          </button>
          <button type="button" className="btn btn-secondary" onClick={onLogBet}>
            Log a bet you've placed
          </button>
          {/* Scanning was buried inside Log a bet (open it, get past the game picker, expand Import a slip). Most people
              already have the slip as a screenshot, so it gets its own door. */}
          <button type="button" className="btn btn-secondary" onClick={onScanSlip}>
            Scan a slip screenshot
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BottomNav({ onAddClick }) {
  const { hasNewActivity, hasUnseenMessages, streak } = useActivity()
  const { openSheet } = useBetSlip()
  const { pathname } = useLocation()
  const [showChooser, setShowChooser] = useState(false)
  // Only a live win streak gets the badge - a loss streak nagging you from
  // the nav bar every time you open the app is a bad feeling to build in on
  // purpose, even though the same run shows up honestly on Tracker either way.
  const showStreak = streak.type === 'won' && streak.count >= 2

  return (
    <nav className="bottom-nav">
      <Link to="/dashboard" className="sidebar-brand">
        <img src="/favicon.svg" alt="" className="brand-mark" />
        Slipmates
      </Link>
      {LEFT_TABS.map((tab) => renderTab(tab, hasNewActivity, hasUnseenMessages, showStreak, streak, pathname))}
      <button type="button" className="bottom-nav-fab" onClick={() => setShowChooser(true)} aria-label="Add a bet or prediction">
        <PlusIcon />
      </button>
      {RIGHT_TABS.map((tab) => renderTab(tab, hasNewActivity, hasUnseenMessages, showStreak, streak, pathname))}
      <button type="button" className="bottom-nav-item bottom-nav-more" onClick={() => window.dispatchEvent(new Event(OPEN_MORE_EVENT))}>
        <span className="bottom-nav-icon">
          <MoreIcon />
          {hasUnseenMessages && <span className="bottom-nav-dot" />}
        </span>
        <span className="bottom-nav-label">More</span>
      </button>
      {DESKTOP_ONLY_TABS.map((tab) => renderTab(tab, hasNewActivity, hasUnseenMessages, showStreak, streak, pathname))}
      {showChooser && (
        <AddChooserSheet
          onClose={() => setShowChooser(false)}
          onLogBet={() => {
            setShowChooser(false)
            // Started inside a group: log it to that group. Anywhere else it opens private (see ManualEntrySheet).
            const inGroup = pathname.match(/^\/groups\/([^/]+)/)?.[1]
            onAddClick(inGroup && inGroup !== 'discover' ? inGroup : undefined)
          }}
          onScanSlip={() => {
            setShowChooser(false)
            const inGroup = pathname.match(/^\/groups\/([^/]+)/)?.[1]
            onAddClick(inGroup && inGroup !== 'discover' ? inGroup : undefined, { scan: true })
          }}
          onPostPrediction={() => {
            setShowChooser(false)
            openSheet()
          }}
        />
      )}
    </nav>
  )
}
