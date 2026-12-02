import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { analytics } from '../lib/analyticsClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import { requestPasswordReset } from '../lib/dataStore.js'
import { isSupabaseConfigured } from '../lib/supabaseClient.js'
import { fetchSportPhoto } from '../api/photoClient.js'
import { PENDING_REFERRAL_KEY } from '../lib/referral.js'
import LandingPitch from '../components/LandingPitch.jsx'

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
  const { signUp, signIn } = useAuth()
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
  const [bannerUrl, setBannerUrl] = useState(null)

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

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'signup') {
        if (!acceptedTerms) throw new Error('You must confirm your age and accept the Terms to continue.')
        const age = ageFromDob(dob)
        if (age == null) throw new Error('Please enter a valid date of birth.')
        if (age < 18) throw new Error('You must be 18 or older to use BetMates.')
        const referredByCode = localStorage.getItem(PENDING_REFERRAL_KEY)
        localStorage.removeItem(PENDING_REFERRAL_KEY)
        const newUser = await signUp({ email, password, displayName, dob, referredByCode })
        analytics.identify(newUser.id)
        analytics.capture('user_signed_up', { referred: !!referredByCode })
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

  if (mode === 'reset') {
    return (
      <div className="auth-page" style={bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : undefined}>
        <div className="auth-page-scrim" />
        <div className="auth-card">
          <h1 className="auth-title">
            <img src="/favicon.svg" alt="" className="auth-logo-mark" />
            BetMates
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

  return (
    <div className="auth-page" style={bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : undefined}>
      <div className="auth-page-scrim" />
      <div className="auth-layout">
        {mode === 'signup' && (
          <LandingPitch onGetStarted={() => document.getElementById('auth-form')?.scrollIntoView({ behavior: 'smooth' })} />
        )}
        <div className="auth-card" id="auth-form">
        <h1 className="auth-title">
          <img src="/favicon.svg" alt="" className="auth-logo-mark" />
          BetMates
        </h1>
        <p className="auth-subtitle">Compare odds. Settle scores with your mates.</p>

        <div className="auth-tabs">
          <button className={mode === 'signup' ? 'auth-tab active' : 'auth-tab'} onClick={() => setMode('signup')} type="button">
            Sign up
          </button>
          <button className={mode === 'signin' ? 'auth-tab active' : 'auth-tab'} onClick={() => setMode('signin')} type="button">
            Sign in
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <label className="field">
              <span>Display name</span>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={30} />
            </label>
          )}

          <label className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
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
              </label>

              <label className="field-check">
                <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
                <span>
                  I confirm I am 18 or older and accept the <Link to="/legal">Terms</Link>, <Link to="/legal">Privacy Policy</Link>{' '}
                  and Responsible Gambling notice.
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
          BetMates does not place bets or hold funds. 18+. Gamble responsibly.{' '}
          <a href="https://www.begambleaware.org" target="_blank" rel="noreferrer">
            BeGambleAware.org
          </a>
        </p>
        </div>
      </div>
    </div>
  )
}
