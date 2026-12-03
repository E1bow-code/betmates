// Single choke point for every paid LLM call (today just sage-propose.js; the CoachGPT
// feature was removed entirely). Returns the provider key
// ONLY when AI_ENABLED === 'true' is set deliberately in the Netlify env, so a
// stray COACH_ANTHROPIC_KEY / OMNIROUTE_API_KEY left in the environment can
// never spend money on its own. Undefined => each caller already degrades
// ("configured: false" / skip) per the app's missing-key contract.
export function aiApiKey(env = process.env) {
  if (env.AI_ENABLED !== 'true') return undefined
  return env.OMNIROUTE_BASE_URL ? env.OMNIROUTE_API_KEY : env.COACH_ANTHROPIC_KEY
}
