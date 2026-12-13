import { Link, useLocation } from 'react-router-dom'
import { CUPS, cupIsOpen } from '../lib/cup.js'
import { formatWindow } from '../lib/eventTemplates.js'
import { isDemoMode } from '../lib/supabaseClient.js'
import { TrophyIcon } from './icons/Icons.jsx'

// A single line on Home while a cup is running or about to start. Home only, like the install banner: it shouldn't
// sit above every page.
export default function CupBanner() {
  const { pathname } = useLocation()
  const cup = CUPS.find((c) => cupIsOpen(c))
  if (pathname !== '/dashboard' || !cup || isDemoMode) return null
  return (
    <Link to="/cup" className="invite-banner" style={{ display: 'block', textDecoration: 'none', margin: '8px 16px' }}>
      <span className="invite-banner-eyebrow icon-row">
        <TrophyIcon width={14} height={14} /> {cup.name}
      </span>
      <strong className="invite-banner-name">Free to enter · {formatWindow(cup.startsAt, cup.endsAt)}</strong>
      <span className="invite-banner-sub">Log a football bet before kickoff - checked by us, so nobody can fake it. See the board →</span>
    </Link>
  )
}
