import { OddsIcon, TrackerIcon, SocialIcon } from './icons/NavIcons.jsx'
import LandingPreview from './LandingPreview.jsx'
import { enterDemo } from '../lib/demoMode.js'

// Shown above the sign-up form for a first-time, logged-out visitor (see
// AuthPage.jsx - only in signup mode, never in signin, so a returning
// person clicking "Sign in" isn't made to scroll past a pitch they don't
// need). Every referral/share link in the app lands here, so this is the
// only place that ever explains what Slipmates actually is before asking
// for an email address.
const FEATURES = [
  {
    Icon: SocialIcon,
    title: 'A leaderboard for every sport',
    body: "Football, UFC, boxing, racing - who's the best bettor in your group, per sport. The receipts stay whether you're up or down."
  },
  {
    Icon: TrackerIcon,
    title: 'Your actual record',
    body: "P&L, ROI, win rate, streaks. Not vibes about who's good at picking winners - numbers."
  },
  {
    Icon: OddsIcon,
    title: 'Odds from the major UK bookmakers',
    body: 'Compare prices across the major UK bookmakers, with links straight to the bet. We never place it for you.'
  }
]

export default function LandingPitch({ onGetStarted }) {
  return (
    <div className="landing-pitch">
      <h2 className="landing-pitch-title">Who's the best bettor in your group?</h2>
      <p className="landing-pitch-lead">
        Log the bets you've placed, share the wins (and the bad beats) with your mates, and let the leaderboard settle who's actually
        good - by sport, by week, with the receipts. Odds comparison included.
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
