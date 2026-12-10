// One choke point for "is this person muted right now?" - every function that sends a push filters its
// subscription list through this, so Account -> "Pause all notifications" holds no matter which job or
// request is sending. (Underscore-prefixed: a shared helper, not an endpoint - same as _cronAuth.js.)
import { isPaused } from '../../src/lib/notificationPause.js'

export async function withoutPaused(supabase, subs) {
  if (!subs?.length) return subs ?? []
  const ids = [...new Set(subs.map((s) => s.user_id))]
  const { data, error } = await supabase.from('profiles').select('id,notification_prefs').in('id', ids)
  // Fail open: if we can't read prefs, a push is a smaller harm than silently dropping everyone's.
  if (error || !data) return subs
  const paused = new Set(data.filter((p) => isPaused(p.notification_prefs)).map((p) => p.id))
  return subs.filter((s) => !paused.has(s.user_id))
}
