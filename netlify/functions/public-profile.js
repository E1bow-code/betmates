// Powers the public, no-login-required profile page (src/pages/PublicProfilePage.jsx,
// routes /u/:code and /user/:id) - looks a visitor's friend code (external
// share links) OR a plain profile id (internal in-app links, where the
// caller already has the real user id in scope but no friend code) up and
// returns their stats computed from PUBLIC bet posts only, same as the
// public feed's own visibility rule. Runs on the service-role key because
// there's no signed-in visitor for RLS to key off (the whole point is it
// works logged out), but deliberately only ever touches visibility='public'
// rows - this is not a general RLS bypass for the caller, just enough to
// answer "what does this one person's public profile show," regardless of
// which of the two ways you found them.
import { createClient } from '@supabase/supabase-js'
import { computeStats } from '../../src/utils/trackerStats.js'
import { earnedBadges } from '../../src/utils/achievements.js'
import { CUPS, computeCupBoard } from '../../src/lib/cup.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

export default async (req) => {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')?.trim().toUpperCase()
  const id = url.searchParams.get('id')?.trim()

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || (!code && !id)) {
    return new Response(JSON.stringify(null), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  try {
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    // code takes priority when both are somehow present - it's the
    // deliberate external/logged-out share path, id is the internal one.
    const profileQuery = supabase.from('profiles').select('id,display_name,created_at,avatar_url,referral_count')
    const { data: profile } = await (code ? profileQuery.eq('friend_code', code) : profileQuery.eq('id', id)).maybeSingle()
    // profile.id wasn't in the original response - it's needed client-side
    // to drive the Follow button (dataStore.followUser/listFollowing key
    // off the target's user id, not their friend code).
    if (!profile) return new Response(JSON.stringify(null), { status: 200, headers: { 'content-type': 'application/json' } })

    const { data: posts } = await supabase
      .from('bet_posts')
      .select('stake,stake_hidden,settled_by,status,potential_return,created_at,settled_at,sport,selections')
      .eq('user_id', profile.id)
      .eq('visibility', 'public')

    const entries = (posts ?? [])
      .filter((p) => !p.stake_hidden && p.settled_by !== 'author') // results the poster marked by hand aren't ours to vouch for
      .map((p) => ({ stake: p.stake, status: p.status, potentialReturn: p.potential_return }))
    const stats = computeStats(entries)
    // Badges are earned from the same public, stake-visible bets the stats use - nothing private feeds them.
    const badgeEntries = (posts ?? [])
      .filter((p) => !p.stake_hidden && p.settled_by !== 'author') // results the poster marked by hand aren't ours to vouch for
      .map((p) => ({
        stake: p.stake,
        status: p.status,
        potentialReturn: p.potential_return,
        sport: p.sport,
        selections: p.selections ?? [],
        settledAt: p.settled_at,
        createdAt: p.created_at
      }))
    const badges = earnedBadges(badgeEntries, 8)

    // Titles: honours the app itself awarded, never self-reported. Monthly champions come from the archived
    // season_results rows (season-rollover.js); a Cup title is whoever tops the verified board once the cup is over.
    // Best effort - a failure here must never take the whole profile down.
    /** @type {{key: string, label: string}[]} */
    const titles = []
    try {
      const { count } = await supabase.from('season_results').select('id', { count: 'exact', head: true }).eq('winner_user_id', profile.id)
      if (count) titles.push({ key: 'monthly', label: count > 1 ? `Monthly champion x${count}` : 'Monthly champion' })
      for (const cup of CUPS) {
        if (new Date(cup.endsAt).getTime() > Date.now()) continue
        const { data: rows } = await supabase.from('cup_entries').select('user_id,status,price').eq('cup', cup.key).limit(5000)
        const board = computeCupBoard((rows ?? []).map((r) => ({ userId: r.user_id, status: r.status, price: Number(r.price) })), {})
        if (board[0]?.qualified && board[0].userId === profile.id) titles.push({ key: cup.key, label: `${cup.name} champion` })
      }
    } catch {
      /* titles are a bonus */
    }

    const recent = (posts ?? [])
      .filter((p) => !p.stake_hidden && p.settled_by !== 'author' && ['won', 'lost'].includes(p.status))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5)
      .map((p) => ({ event: p.selections?.[0]?.event ?? 'Bet', sport: p.sport, status: p.status }))

    return new Response(
      JSON.stringify({
        id: profile.id,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url,
        memberSince: profile.created_at,
        referralCount: profile.referral_count,
        stats,
        badges,
        titles,
        recent
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}
