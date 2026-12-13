import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import { formatRelativeTime } from '../utils/format.js'
import EmptyState from '../components/EmptyState.jsx'
import { CheckIcon } from '../components/icons/Icons.jsx'

// Inbox for the Account page's "Suggest a change" box. Same is_admin gating and report-card markup as
// AdminErrorLogsPage (client-side for UX, the "admins read suggestions" RLS policy is the real enforcement).
export default function AdminSuggestionsPage() {
  const { user } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    if (!user.isAdmin) return
    dataStore
      .listSuggestions()
      .then(setItems)
      .catch((err) => setError(err.message))
  }, [user.isAdmin])

  if (!user.isAdmin) return <Navigate to="/odds" replace />

  async function handleDone(id) {
    setBusyId(id)
    try {
      await dataStore.deleteSuggestion(id)
      setItems((list) => list.filter((x) => x.id !== id))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div className="topbar">
        <Link to="/account" className="back">
          &larr; Account
        </Link>
        <h1>Suggestions</h1>
      </div>

      {error && <div className="error">Couldn't load suggestions: {error}</div>}
      {!error && items === null && <div className="loading">Loading suggestions…</div>}
      {items && !items.length && <EmptyState icon={<CheckIcon width={26} height={26} />} title="Inbox empty" subtitle="No suggestions waiting." />}

      {items && items.length > 0 && (
        <div className="report-list">
          {items.map((x) => (
            <div key={x.id} className="report-card">
              <div className="report-card-meta">
                {formatRelativeTime(x.createdAt)} · {x.displayName || 'unknown'} · {x.page || 'unknown page'}
              </div>
              <div className="report-card-title" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {x.message}
              </div>
              <div className="report-card-actions">
                <button className="btn btn-ghost btn-small" disabled={busyId === x.id} onClick={() => handleDone(x.id)}>
                  Done
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
