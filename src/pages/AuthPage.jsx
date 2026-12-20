import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { analytics } from '../lib/analyticsClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import { requestPasswordReset, signInWithGoogle } from '../lib/dataStore.js'
import { isSupabaseConfigured } from '../lib/supabaseClient.js'
import { GOOGLE_SIGNIN_ENABLED } from '../lib/features.js'
import { fetchSportPhoto } from '../api/photoClient.js'
import { PENDING_REFERRAL_KEY, readPendingSignupSource, clearPendingSignupSource } from '../lib/referral.js'
import { suggestEmailCorrection } from '../utils/emailTypo.js'
import LandingPitch from '../components/LandingPitch.jsx'
import InviteBanner from '../components/InviteBanner.jsx'
import { readInviteFromPage, inviteMatchesPending, readMissingInviteFromPage, missingInviteMatchesPending } from '../lib/inviteContext.js'

function todayMinusYears(years) {
  const d = new Date()
  d.setFullYear(d.getFullYear() - years)
  return d.toISOString().slice(0, 10)
}

// The date input's `max` attribute stops the picker UI offering an under-18
// date, but it's not a real guard: a typed/pasted/programmatic value sails
// past it in several browsers, and nothing stops an empty field either. Age
// is a legal gate here, so compute it and block on submit rather than trust
// the control. Returns null for an absent or unparseable date.
function ageFromDob(dob) {
  if (!dob) return null
  const d = new Date(dob)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
  return age
}

export default function AuthPage() {
  const { signUp, signIn, signOut, pendingProfile, completeProfile } = useAuth()
  // Greet someone who arrived through a group invite link by group name (data from the edge function).
  const [invite] = useState(() => {
    const found = readInviteFromPage()
    let pending = null
    try {
      pending = localStorage.getItem('betmates:pendingJoinCode')
    } catch {
      /* ignore */
    }
    return inviteMatchesPending(found, pending) ? found : null
  })
  // The link they followed points at no group (mistyped, or the group was deleted): say so, and don't carry the dead code
  // through sign-up, which would end on a "Couldn't join" page.
  const [linkIsDead] = useState(() => {
    let pending = null
    try {
      pending = localStorage.getItem('betmates:pendingJoinCode')
    } catch {
      /* ignore */
    }
    const dead = missingInviteMatchesPending(readMissingInviteFromPage(), pending)
    if (dead) {
      try {
        localStorage.removeItem('betmates:pendingJoinCode')
      } catch {
        /* ignore */
      }
    }
    return dead
  })
  const [mode, setMode] = useState('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [dob, setDob] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [bannerUrl, setBannerUrl] = useState(null)
  const emailSuggestion = mode === 'signup' ? suggestEmailCorrection(email) : null

  useEffect(() => {
    fetchSportPhoto('auth').then(setBannerUrl)
  }, [])

  async function handleResetRequest(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await requestPasswordReset(email)
      setResetSent(true)
      analytics.capture('password_reset_requested')
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGoogle() {
    setError(null)
    setGoogleBusy(true)
    try {
      await signInWithGoogle() // navigates away to Google; on success this page is gone
    } catch (err) {
      setError(err.message)
      setGoogleBusy(false)
    }
  }

  // Back from Google with a session but no profile yet: collect what the
  // sign-up form would have (name, date of birth, terms) so the 18+ gate and
  // accepted-terms stamp apply to Google sign-ups exactly as to email ones.
  async function handleCompleteProfile(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (!acceptedTerms) throw new Error('You must confirm your age and accept the Terms to continue.')
      const age = ageFromDob(dob)
      if (age == null) throw new Error('Please enter a valid date of birth.')
      if (age < 18) throw new Error('You must be 18 or older to use Slipmates.')
      const referredByCode = localStorage.getItem(PENDING_REFERRAL_KEY)
      const signupSource = readPendingSignupSource()
      localStorage.removeItem(PENDING_REFERRAL_KEY)
      clearPendingSignupSource()
      const newUser = await completeProfile({ displayName: displayName || pendingProfile.suggestedName, dob, referredByCode, signupSource })
      analytics.identify(newUser.id)
      analytics.capture('user_signed_up', { referred: !!referredByCode, method: 'google', source: signupSource })
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'signup') {
        if (!acceptedTerms) throw new Error('You must confirm your age and accept the Terms to continue.')
        const age = ageFromDob(dob)
        if (age == null) throw new Error('Please enter a valid date of birth.')
        if (age < 18) throw new Error('You must be 18 or older to use Slipmates.')
        const referredByCode = localStorage.getItem(PENDING_REFERRAL_KEY)
        const signupSource = readPendingSignupSource()
        localStorage.removeItem(PENDING_REFERRAL_KEY)
        clearPendingSignupSource()
        const newUser = await signUp({ email, password, displayName, dob, referredByCode, signupSource })
        analytics.identify(newUser.id)
        analytics.capture('user_signed_up', { referred: !!referredByCode, source: signupSource })
      } else {
        const existing = await signIn({ email, password })
        analytics.identify(existing.id)
        analytics.capture('user_signed_in')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (pendingProfile) {
    return (
      <div className="auth-page" style={bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : undefined}>
        <div className="auth-page-scrim" />
        <div className="auth-card">
          <h1 className="auth-title">
            <img src="/favicon.svg" alt="" className="auth-logo-mark" />
            Slipmates
          </h1>
          <p className="auth-subtitle">One last step, {pendingProfile.suggestedName || 'mate'}</p>
          <p className="hint">Signed in with Google as {pendingProfile.email}. Just confirm a couple of things:</p>
          <form className="auth-form" onSubmit={handleCompleteProfile}>
            <label className="field">
              <span>Display name</span>
              <input
                value={displayName || pendingProfile.suggestedName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                maxLength={30}
              />
            </label>
            <label className="field">
              <span>Date of birth</span>
              <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={todayMinusYears(18)} required />
              <span className="field-help">Used only to confirm you are 18 or older.</span>
            </label>
            <label className="field-check">
              <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
              <span>
                I confirm I am 18 or older and accept the <Link to="/legal">Terms</Link>, <Link to="/legal">Privacy Policy</Link> and{' '}
                <Link to="/legal">Responsible Gambling notice</Link>.
              </span>
            </label>
            {error && <div className="auth-error">{error}</div>}
            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? 'Please wait…' : 'Finish and start'}
            </button>
            <button className="auth-forgot-link" type="button" onClick={signOut}>
              Use a different account
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (mode === 'reset') {
    return (
      <div className="auth-page" style={bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : undefined}>
        <div className="auth-page-scrim" />
        <div className="auth-card">
          <h1 className="auth-title">
            <img src="/favicon.svg" alt="" className="auth-logo-mark" />
            Slipmates
          </h1>
          <p className="auth-subtitle">Reset your password</p>

          {resetSent ? (
            <>
              <p className="hint">
                If an account exists for <strong>{email}</strong>, a reset link is on its way - check your inbox.
              </p>
              <button className="btn btn-secondary" onClick={() => setMode('signin')} type="button">
                Back to sign in
              </button>
            </>
          ) : (
            <form className="auth-form" onSubmit={handleResetRequest}>
              <label className="field">
                <span>Email</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /* eslint-disable-line jsx-a11y/no-autofocus -- deliberate: focus the email field on the sign-in/up form */ />
              </label>

              {error && <div className="auth-error">{error}</div>}
              {!isSupabaseConfigured && <div className="auth-error">Password reset needs a connected Supabase project.</div>}

              <button className="btn btn-primary" type="submit" disabled={submitting || !isSupabaseConfigured}>
                {submitting ? 'Sending…' : 'Send reset link'}
              </button>
              <button className="btn btn-ghost" onClick={() => setMode('signin')} type="button">
                Back to sign in
              </button>
            </form>
          )}
        </div>
      </div>
    )
  }

  const pitch = <LandingPitch onGetStarted={() => document.getElementById('auth-form')?.scrollIntoView({ behavior: 'smooth' })} />

  return (
    <div className="auth-page" style={bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : undefined}>
      <div className="auth-page-scrim" />
      <div className="auth-layout">
        <InviteBanner invite={invite} />
        {linkIsDead && (
          <div className="invite-banner invite-banner-dead" role="status">
            <strong className="invite-banner-name">That invite link isn't working</strong>
            <span className="invite-banner-sub">
              It may have been copied wrongly, or the group no longer exists. Ask your mate to send the link again. You can still sign up and
              start your own group.
            </span>
          </div>
        )}
        {/* An invited friend sees the sign-up form straight away; the pitch moves below it. */}
        {mode === 'signup' && !invite && pitch}
        <div className="auth-card" id="auth-form">
        <h1 className="auth-title">
          <img src="/favicon.svg" alt="" className="auth-logo-mark" />
          Slipmates
        </h1>
        <p className="auth-subtitle">Your group chat for bets. Settle scores with your mates.</p>

        <div className="auth-tabs">
          <button className={mode === 'signup' ? 'auth-tab active' : 'auth-tab'} onClick={() => setMode('signup')} type="button">
            Sign up
          </button>
          <button className={mode === 'signin' ? 'auth-tab active' : 'auth-tab'} onClick={() => setMode('signin')} type="button">
            Sign in
          </button>
        </div>

        {isSupabaseConfigured && GOOGLE_SIGNIN_ENABLED && (
          <>
            <button className="btn btn-secondary auth-google" type="button" onClick={handleGoogle} disabled={googleBusy}>
              <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
                <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
              </svg>
              {googleBusy ? 'Opening Google…' : 'Continue with Google'}
            </button>
            <p className="auth-or">or use your email</p>
          </>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <label className="field">
              <span>Display name</span>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={30} />
            </label>
          )}

          <label className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            {emailSuggestion && (
              <button type="button" className="email-typo-suggest" onClick={() => setEmail(emailSuggestion)}>
                Did you mean {emailSuggestion}?
              </button>
            )}
          </label>

          <label className="field">
            <span>Password</span>
            <div className="input-password">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              />
              <button
                type="button"
                className="input-password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {mode === 'signup' && (
            <>
              <label className="field">
                <span>Date of birth</span>
                <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={todayMinusYears(18)} required />
                <span className="field-help">Used only to confirm you are 18 or older.</span>
              </label>

              <label className="field-check">
                <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
                <span>
                  I confirm I am 18 or older and accept the <Link to="/legal">Terms</Link>, <Link to="/legal">Privacy Policy</Link>{' '}
                  and <Link to="/legal">Responsible Gambling notice</Link>.
                </span>
              </label>
            </>
          )}

          {mode === 'signin' && (
            <button className="auth-forgot-link" type="button" onClick={() => setMode('reset')}>
              Forgot password?
            </button>
          )}

          {error && <div className="auth-error">{error}</div>}

          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-footnote">
          Slipmates does not place bets or hold funds. 18+. Gamble responsibly.{' '}
          <a href="https://www.begambleaware.org" target="_blank" rel="noreferrer">
            BeGambleAware.org
          </a>
        </p>
        </div>
        {mode === 'signup' && invite && pitch}
      </div>
    </div>
  )
}
