import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as dataStore from '../lib/dataStore.js'
import { BETS_CHANGED_EVENT } from '../lib/betEvents.js'
import { buildMatesActivity } from '../utils/matesActivity.js'
import { formatRelativeTime } from '../utils/format.js'
import { formatOdds } from '../utils/oddsFormat.js'
import { useOddsFormat } from '../context/OddsFormatContext.jsx'
import Avatar from './Avatar.jsx'

const STATUS_LABEL = { open: 'Pending', won: 'Won', lost: 'Lost', void: 'Void', placed: 'Placed' }

// The point of the app, on the screen people open every day: what your mates just did.
// Home used to show only the (empty, stranger) public feed, so a member whose group was
// busy still saw "Nothing here yet". Renders nothing until there's something to show.
export default function MatesActivity({ userId, limit = 3 }) {
  const { format } = useOddsFormat()
  const [rows, setRows] = useState(null)

  useEffect(() => {
    let cancelled = false
    function load() {
      dataStore
        .listMyGroups(userId)
        .then((groups) =>
          Promise.all(
            groups.slice(0, 6).map((group) =>
              Promise.all([dataStore.listBetPosts(group.id), dataStore.listGroupMembers(group.id)]).then(([posts, members]) => ({
                group,
                posts,
                names: Object.fromEntries(members.map((m) => [m.id, m.displayName]))
              }))
            )
          )
        )
        .then((data) => {
          if (!cancelled) setRows(buildMatesActivity(data, userId))
        })
        .catch(() => {
          if (!cancelled) setRows([])
        })
    }
    load()
    window.addEventListener(BETS_CHANGED_EVENT, load)
    return () => {
      cancelled = true
      window.removeEventListener(BETS_CHANGED_EVENT, load)
    }
  }, [userId])

  if (!rows?.length) return null

  return (
    <section className="mates-activity" aria-label="Your mates' latest bets">
      <h2 className="mates-activity-title">Your mates' latest</h2>
      <div className="mates-activity-list">
        {rows.slice(0, limit).map((r) => (
          <Link key={r.id} to={`/groups/${r.groupId}?bet=${r.id}`} className="mates-activity-row">
            <Avatar name={r.displayName} size={30} />
            <span className="mates-activity-main">
              <span className="mates-activity-who">
                <strong>{r.name}</strong> · {r.groupName} · {formatRelativeTime(r.createdAt)}
              </span>
              <span className="mates-activity-what">
                {r.event} - {r.pick}
                {r.extraLegs ? ` +${r.extraLegs} more` : ''} @ {formatOdds(r.odds, format)}
              </span>
            </span>
            <span className={`mates-activity-status status-${r.status}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
          </Link>
        ))}
      </div>
      {rows.length > limit && (
        <Link to="/groups" className="mates-activity-more">
          See all your mates' bets →
        </Link>
      )}
    </section>
  )
}
