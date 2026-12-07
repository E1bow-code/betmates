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
    Icon: OddsIcon,
    title: 'Every sport, one place',
    body: 'Football, racing, UFC, tennis and more, compared across the major UK bookmakers - with real links straight to the bet.'
  },
  {
    Icon: TrackerIcon,
    title: 'Your actual record',
    body: "P&L, ROI, win rate, streaks. Not vibes about who's good at picking winners - numbers."
  },
  {
    Icon: SocialIcon,
    title: 'Answer to your mates',
    body: "Leaderboards for every sport - football, UFC, boxing and more. The receipts stay whether you're up or down."
  }
]

export default function LandingPitch({ onGetStarted }) {
  return (
    <div className="landing-pitch">
      <h2 className="landing-pitch-title">Odds are, you talk a big game.</h2>
      <p className="landing-pitch-lead">
        Slipmates compares odds across the major UK bookmakers, logs the bets you back - your pick, your stake - and keeps the score
        with your mates, so "I called it" actually means something.
      </p>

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
        Try it without an account
      </button>
    </div>
  )
}
