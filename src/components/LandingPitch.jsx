import { Link } from 'react-router-dom'
import { TrackerIcon, SocialIcon, HomeIcon } from './icons/NavIcons.jsx'
import { TrophyIcon } from './icons/Icons.jsx'
import LandingPreview from './LandingPreview.jsx'
import { enterDemo } from '../lib/demoMode.js'
import { CUPS, cupIsOpen } from '../lib/cup.js'
import { formatWindow } from '../lib/eventTemplates.js'

// Shown above the sign-up form for a first-time, logged-out visitor (see
// AuthPage.jsx - only in signup mode, never in signin, so a returning
// person clicking "Sign in" isn't made to scroll past a pitch they don't
// need). Every referral/share link in the app lands here, so this is the
// only place that ever explains what Slipmates actually is before asking
// for an email address.
const FEATURES = [
  {
    Icon: HomeIcon,
    title: "Everyone's slips in one place",
    body: "See what your mates backed and what's still open - no scrolling back through a chat full of screenshots."
  },
  {
    Icon: SocialIcon,
    title: 'A leaderboard that settles it',
    body: "Who's up this week, who's down, and a crown for the Winner of the Week. We check results for you, so nobody can mark their own bet a win. A slip typed in by hand can be marked by its poster, but it doesn't count on the board."
  },
  {
    Icon: TrackerIcon,
    title: 'Your own record too',
    body: 'P&L, win rate and streaks, kept for you - private unless you choose to post a slip to the group.'
  }
]

export default function LandingPitch({ onGetStarted }) {
  const cup = CUPS.find((c) => cupIsOpen(c))
  return (
    <div className="landing-pitch">
      {cup && (
        <Link to="/cup" className="landing-cup-callout">
          <span className="invite-banner-eyebrow icon-row">
            <TrophyIcon width={14} height={14} /> {cup.name}
          </span>
          <strong className="landing-cup-title">Free Boxing Day competition · {formatWindow(cup.startsAt, cup.endsAt)}</strong>
          <span className="landing-cup-sub">Log football picks, we check them, the board ranks who actually called it. See how it works →</span>
        </Link>
      )}
      <h2 className="landing-pitch-title">Your group chat for bets, with a leaderboard that settles the arguments.</h2>
      <p className="landing-pitch-lead">
        Post the slips you've placed and see what everyone backed - nobody has to scroll back through screenshots to work out who
        actually finished up this week.
      </p>

      {/* Up here, not at the bottom: seeing a group with a crowned leader and the "Ouch" reactions is what makes people
          get it, so the demo is the first thing on offer rather than something found after scrolling the pitch. */}
      <div className="landing-cta-row">
        <button className="btn btn-primary landing-cta" type="button" onClick={enterDemo}>
          See a demo group
        </button>
        <button className="btn btn-secondary landing-cta" type="button" onClick={onGetStarted}>
          Sign up free ↓
        </button>
      </div>

      <LandingPreview />

      <div className="landing-features">
        {FEATURES.map(({ Icon, title, body }) => (
          <div className="landing-feature" key={title}>
            <div className="landing-feature-icon-tile">
              <Icon width={24} height={24} />
            </div>
            <div>
              <div className="landing-feature-title">{title}</div>
              <p className="landing-feature-body">{body}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="landing-trust">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.5 5 6.5v5c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9v-5l-7-3Z" />
          <path d="m9 12 2.2 2.2L15.5 10" />
        </svg>
        <span>Slipmates never places a real bet or moves real money - just your own logged picks and honest odds.</span>
      </div>

      <button className="btn btn-primary landing-cta" type="button" onClick={onGetStarted}>
        Get started free ↓
      </button>
      <button className="btn btn-secondary landing-cta" type="button" onClick={enterDemo}>
        See a demo group
      </button>
    </div>
  )
}
