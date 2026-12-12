import { createClient } from '@supabase/supabase-js'

// Durable, cross-instance cache (scores_cache table) sitting in front of apiCache.js's per-warm-instance map. The
// in-memory map alone re-fetched from the provider on every cold start and, under concurrency, each instance
// ran its own credits down. This lets the first fetch of a key serve every other instance until it expires -
// write-through, with the service-role key (the read policy is public, but the write isn't). No-ops when
// Supabase isn't configured, so a keyless/local deploy behaves exactly as before; every DB call fails soft to a
// miss so a cache hiccup can never break a scores response. Shared by scores.js and espn-results.js.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

let _cacheDb
function cacheDb() {
  if (_cacheDb !== undefined) return _cacheDb
  _cacheDb = SUPABASE_URL && SERVICE_ROLE_KEY ? createClient(SUPABASE_URL, SERVICE_ROLE_KEY) : null
  return _cacheDb
}

export async function durableGet(key) {
  const db = cacheDb()
  if (!db) return null
  try {
    const { data } = await db.from('scores_cache').select('payload, expires_at').eq('cache_key', key).maybeSingle()
    if (!data || new Date(data.expires_at).getTime() <= Date.now()) return null
    return data.payload
  } catch {
    return null
  }
}

export async function durableSet(key, payload, ttl) {
  const db = cacheDb()
  if (!db) return
  try {
    await db
      .from('scores_cache')
      .upsert({ cache_key: key, payload, expires_at: new Date(Date.now() + ttl).toISOString(), fetched_at: new Date().toISOString() })
  } catch {
    // best-effort - a cache write failure must never fail the response
  }
}
