import { Link } from 'react-router-dom'
import { useActivity } from '../context/ActivityContext.jsx'
import { AlertsIcon, MoreIcon } from './icons/NavIcons.jsx'
import { OPEN_MORE_EVENT } from './MoreMenu.jsx'

// Persistent logo + notification-bell row, mounted once at the top of
// .app-content (see App.jsx's Shell) rather than per-page - the app had no
// shared top chrome before this (every page built its own local topbar),
// and the bell is now the only way to reach /alerts since BottomNav's
// restructure dropped it as a dedicated tab. Desktop hides the wordmark
// (the sidebar already shows it) and keeps just the bell - see the
// >=880px rules in style.css.
export default function AppHeader() {
  const { hasUnseenNotifications, hasUnseenMessages } = useActivity()

  return (
    <div className="app-header">
      <Link to="/dashboard" className="app-header-brand">
        <img src="/favicon.svg" alt="" className="brand-mark" />
        Slipmates
      </Link>
      <div className="app-header-actions">
        <Link to="/alerts" className="app-header-bell" aria-label={`Alerts${hasUnseenNotifications ? ' - unread' : ''}`}>
          <AlertsIcon />
          {hasUnseenNotifications && <span className="bottom-nav-dot" />}
        </Link>
        {/* Mobile-only: desktop shows the menu as a sidebar block instead. */}
        <button
          type="button"
          className="app-header-bell app-header-more"
          aria-label={`More${hasUnseenMessages ? ' - unread messages' : ''}`}
          onClick={() => window.dispatchEvent(new Event(OPEN_MORE_EVENT))}
        >
          <MoreIcon />
          {hasUnseenMessages && <span className="bottom-nav-dot" />}
        </button>
      </div>
    </div>
  )
}
