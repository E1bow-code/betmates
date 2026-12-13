import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import { CHANNELS, creatorLink, kitCaptions } from '../lib/referral.js'
import { shareLeagueCard } from '../lib/shareImage.js'

// "Creator kit": everything a tipster or group host needs to bring followers in - a league to point them at, a link
// per channel (so you can see where sign-ups came from), a share card sized for TikTok/Reels/Stories, and captions
// that already carry the 18+ line. Every link credits the creator as the referrer (src/lib/referral.js) so the
// referral tiers count league joiners too.
export default function TipsterKitPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [groups, setGroups] = useState(null)
  const [leagueId, setLeagueId] = useState('')
  const [stats, setStats] = useState(null)
  const [captionChannel, setCaptionChannel] = useState('tiktok')
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    dataStore
      .listMyGroups(user.id)
      .then((list) => {
        setGroups(list)
        setLeagueId((cur) => cur || list[0]?.id || '')
      })
      .catch(() => setGroups([]))
    dataStore.referralBreakdown(user.id).then(setStats).catch(() => setStats(null))
  }, [user.id])

  const league = groups?.find((g) => g.id === leagueId) ?? null
  const origin = window.location.origin
  const link = (src) => creatorLink({ origin, friendCode: user.friendCode, leagueCode: league?.inviteCode ?? null, src })
  const captions = useMemo(
    () => kitCaptions({ league: league?.name ?? `${user.displayName}'s league`, link: creatorLink({ origin, friendCode: user.friendCode, leagueCode: league?.inviteCode ?? null, src: captionChannel }), channel: captionChannel }),
    [league, user.displayName, user.friendCode, captionChannel, origin]
  )

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`${what} copied`)
    } catch {
      showToast("Couldn't copy - press and hold the text instead")
    }
  }

  async function handleCard(format) {
    if (!league) return
    setBusy(format)
    try {
      await shareLeagueCard({
        league: league.name,
        inviter: user.displayName,
        code: league.inviteCode,
        linkText: link(null).replace(/^https?:\/\//, '').split('?')[0],
        url: link(null),
        format
      })
    } catch {
      // the share sheet being dismissed is not an error
    } finally {
      setBusy(null)
    }
  }

  const total = stats?.total ?? null
  const sources = stats ? Object.entries(stats.bySource).sort((a, b) => b[1] - a[1]) : []

  return (
    <div>
      <div className="topbar">
        <Link to="/account" className="back">
          &larr; Account
        </Link>
        <h1>Creator kit</h1>
      </div>
      <p className="hint">Running a tipster page or a big group? Everything here brings people into a league you host - and every link counts as your referral.</p>

      <div className="account-section">
        <h2 className="market-title">1. Your league</h2>
        {groups === null ? (
          <p className="hint">Loading…</p>
        ) : groups.length === 0 ? (
          <p className="hint">
            You're not in a league yet. <Link to="/groups">Start one</Link> - give it a name your followers will recognise - then come back.
          </p>
        ) : (
          <label className="field">
            <span>Send people to</span>
            <select value={leagueId} onChange={(e) => setLeagueId(e.target.value)}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {league && (
        <>
          <div className="account-section">
            <h2 className="market-title">2. A link for each place you post</h2>
            <p className="hint">Use a different link per platform and you'll see which one brings people in.</p>
            <div className="kit-links">
              {CHANNELS.map((c) => (
                <div key={c.key} className="kit-link-row">
                  <div className="kit-link-meta">
                    <b>{c.label}</b>
                    <span className="kit-link">{link(c.key).replace(/^https?:\/\//, '')}</span>
                  </div>
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => copy(link(c.key), `${c.label} link`)}>
                    Copy
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="account-section">
            <h2 className="market-title">3. Share card</h2>
            <p className="hint">Sized for TikTok, Reels and Stories, or a feed post. Saves to your photos or opens your share sheet.</p>
            <div className="invite-actions">
              <button type="button" className="btn btn-primary btn-small" disabled={busy !== null} onClick={() => handleCard('story')}>
                {busy === 'story' ? 'Making it…' : 'Story / TikTok (9:16)'}
              </button>
              <button type="button" className="btn btn-secondary btn-small" disabled={busy !== null} onClick={() => handleCard('post')}>
                {busy === 'post' ? 'Making it…' : 'Feed post (4:5)'}
              </button>
            </div>
          </div>

          <div className="account-section">
            <h2 className="market-title">4. Captions</h2>
            <label className="field">
              <span>Posting on</span>
              <select value={captionChannel} onChange={(e) => setCaptionChannel(e.target.value)}>
                {CHANNELS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="kit-captions">
              {captions.map((c) => (
                <div key={c.id} className="kit-caption">
                  <b>{c.label}</b>
                  <p>{c.text}</p>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => copy(c.text, 'Caption')}>
                    Copy caption
                  </button>
                </div>
              ))}
            </div>
            <p className="hint">Keep the 18+ line in. Never promise winnings or call a pick a sure thing.</p>
          </div>
        </>
      )}

      <div className="account-section">
        <h2 className="market-title">Who's joined</h2>
        <p className="hint">{total === null ? 'Loading…' : total === 0 ? 'Nobody yet - share a link above.' : `${total} ${total === 1 ? 'person' : 'people'} joined through your links.`}</p>
        {sources.length > 0 && (
          <ul className="kit-sources">
            {sources.map(([src, n]) => (
              <li key={src}>
                <span>{CHANNELS.find((c) => c.key === src)?.label ?? src}</span>
                <b>{n}</b>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
