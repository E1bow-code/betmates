import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useActivity } from '../context/ActivityContext.jsx'
import { useEscapeKey } from '../lib/useEscapeKey.js'
import { useDelayedClose } from '../lib/useDelayedClose.js'
import { MORE_MENU_ICONS } from './icons/MoreMenuIcons.jsx'
import { backdropDismissProps } from '../lib/sheetDismiss.js'
import { SHOW_EXTRAS } from '../lib/features.js'
import { CUPS, cupIsOpen } from '../lib/cup.js'

// One-line "what's in here" blurbs for the three top-level destinations, so
// the menu explains where each row goes rather than making the label do all
// the work. Group children stay label-only - they're already grouped under a
// heading that gives them context.
const ITEM_DESC = {
  '/odds': 'Best odds across the bookies',
  '/messages': 'Chats with your mates',
  '/explore': 'Best bettors by sport',
  '/cup': 'Free football leaderboard, 26 Dec - 1 Jan'
}

export const OPEN_MORE_EVENT = 'betmates:open-more'
const EXPANDED_KEY = 'betmates:moreMenuExpanded'

const GROUPS = [
  {
    key: 'stats',
    label: 'Stats & History',
    items: [
      { to: '/insights', label: 'Insights' },
      ...(SHOW_EXTRAS ? [{ to: '/achievements', label: 'Achievements' }, { to: '/hall-of-fame', label: 'Hall of Fame' }] : [])
    ]
  },
  {
    key: 'support',
    label: 'Support',
    items: [
      { to: '/help', label: 'Help & FAQ' },
      { to: '/legal', label: 'Legal & Privacy' }
    ]
  }
]

// Groups start expanded (nothing here should cost a 3rd tap to reach on
// top of opening this menu) unless the user has actually collapsed one
// themselves before - that choice is what EXPANDED_KEY remembers.
function loadExpanded(allKeys) {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY)
    if (raw == null) return new Set(allKeys)
    return new Set(JSON.parse(raw))
  } catch {
    return new Set(allKeys)
  }
}

// Secondary nav for pages that don't belong on BottomNav's five primary tabs
// - they used to be reachable only through one-off links buried on unrelated
// pages (Achievements/Insights from Tracker, Hall of Fame from the
// Leaderboard segment, Help from the bottom of Account) or, for Discover, only through a bottom-nav slot that
// could be hidden with no way back in. Mounted once at the App shell level
// (there's no persistent per-page top bar to hang a trigger off - every page
// builds its own .topbar independently) so it's present on every screen.
// Renders twice - a mobile trigger + bottom sheet, and a desktop block
// appended below BottomNav's sidebar rows - with CSS (not JS) picking which
// one shows at the 880px breakpoint BottomNav already uses, so there's no
// layout flash while resizing.
export default function MoreMenu() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)

  // The trigger lives in AppHeader (it used to be a floating button that sat on top of page
  // content); it asks us to open via this event so the sheet's state stays here.
  useEffect(() => {
    const openMenu = () => setOpen(true)
    window.addEventListener(OPEN_MORE_EVENT, openMenu)
    return () => window.removeEventListener(OPEN_MORE_EVENT, openMenu)
  }, [])

  const groups = user.isAdmin
    ? [
        ...GROUPS,
        {
          key: 'admin',
          label: 'Admin',
          items: [
            { to: '/admin/agents', label: 'Agent HQ' },
            { to: '/admin/reports', label: 'Reported posts' },
            { to: '/admin/errors', label: 'Error logs' },
            { to: '/admin/suggestions', label: 'Suggestions' },
            { to: '/admin/analytics', label: 'Analytics' }
          ]
        }
      ]
    : GROUPS
  const [expanded, setExpanded] = useState(() => loadExpanded(groups.map((g) => g.key)))

  const { closing, requestClose } = useDelayedClose(() => setOpen(false))
  useEscapeKey(requestClose, open)

  function toggleGroup(key) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      localStorage.setItem(EXPANDED_KEY, JSON.stringify([...next]))
      return next
    })
  }

  return (
    <>
      {open && (
        <div className={`sheet-backdrop${closing ? ' closing' : ''}`} {...backdropDismissProps(requestClose)}>
          <div className={`sheet${closing ? ' closing' : ''}`}>
            <div className="sheet-handle" />
            <h2 className="sheet-title">More</h2>
            <MoreMenuContents groups={groups} expanded={expanded} onToggleGroup={toggleGroup} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="more-menu-desktop">
        <MoreMenuContents groups={groups} expanded={expanded} onToggleGroup={toggleGroup} />
      </div>
    </>
  )
}

function MoreMenuItem({ to, label, desc, badge, featured, onNavigate }) {
  const Icon = MORE_MENU_ICONS[to]
  return (
    <Link to={to} className={featured ? 'more-menu-item more-menu-item--featured' : 'more-menu-item'} onClick={onNavigate}>
      {Icon && (
        <span className="more-menu-item-icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <span className="more-menu-item-text">
        <span className="more-menu-item-label">
          {label}
          {badge && <span className="more-menu-badge" />}
        </span>
        {desc && <span className="more-menu-item-desc">{desc}</span>}
      </span>
      <span className="more-menu-chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  )
}

// Discover gets a distinct, featured treatment (see .more-menu-item--featured
// in style.css) rather than blending into the flat list below it - on
// mobile especially, everything here sits behind the "More" trigger/sheet,
// which is one extra tap deeper than BottomNav, so the single most-used
// destination in this drawer needs to actually stand out once you're in it,
// not just be first in the list.
function MoreMenuContents({ groups, expanded, onToggleGroup, onNavigate }) {
  const { hasUnseenMessages } = useActivity()
  return (
    <div className="more-menu-list">
      <MoreMenuItem to="/odds" label="Discover" desc={ITEM_DESC['/odds']} featured onNavigate={onNavigate} />
      <MoreMenuItem to="/messages" label="Messages" desc={ITEM_DESC['/messages']} badge={hasUnseenMessages} onNavigate={onNavigate} />
      <MoreMenuItem to="/explore" label="Leaderboards" desc={ITEM_DESC['/explore']} onNavigate={onNavigate} />
      {CUPS.some((c) => cupIsOpen(c)) && <MoreMenuItem to="/cup" label="Festive Cup" desc={ITEM_DESC['/cup']} onNavigate={onNavigate} />}
      {groups.map((group) => (
        <div key={group.key} className="more-menu-group">
          <button type="button" className="more-menu-group-toggle" onClick={() => onToggleGroup(group.key)}>
            {group.label}
            <span className="more-menu-caret">{expanded.has(group.key) ? '▾' : '▸'}</span>
          </button>
          {expanded.has(group.key) && (
            <div className="more-menu-group-items">
              {group.items.map((item) => (
                <MoreMenuItem key={item.to} to={item.to} label={item.label} onNavigate={onNavigate} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
