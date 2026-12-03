// Supabase is optional at dev-time: if env vars aren't set, dataStore.js
// falls back to a localStorage-backed mock so the app is fully usable
// before a real Supabase project exists. See supabase/schema.sql for the
// table definitions to run once a project is created.

import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// "Try it without an account" (src/lib/demoMode.js) sets this flag and reloads,
// which flips the whole app onto the localStorage backend with a pre-filled
// demo group - no sign-up, no server calls, nothing saved remotely. Read here
// (not via demoMode.js) because this module loads first and must stay
// dependency-free; the flag is only ever changed with a full reload, so a
// plain constant is safe.
export const DEMO_FLAG_KEY = 'betmates:demo'
function demoFlag() {
  try {
    return localStorage.getItem(DEMO_FLAG_KEY) === '1'
  } catch {
    return false
  }
}
export const isDemoMode = demoFlag()

export const supabase = url && anonKey && !isDemoMode ? createClient(url, anonKey) : null
export const isSupabaseConfigured = Boolean(supabase)
