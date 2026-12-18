// @ts-check
// localStorage-backed mock backend. Used when Supabase isn't configured
// (no VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY) so the app is fully
// clickable in dev before a real project exists. Mirrors the async shape
// of the Supabase-backed functions in dataStore.js - swapping one for the
// other requires no UI changes. NOT for production use: "auth" here is
// unhashed and purely local to the browser.

import { computeStreak, computeLongestWinStreak } from '../utils/trackerStats.js'
import { bucketByDay, distinctUsersSince } from '../utils/adminAnalyticsAgg.js'
import { freezesGranted, computeStreakTransition } from '../utils/dailyStreak.js'
import { saveVideoBlob, getVideoBlob } from './videoStore.js'
import { savePhotoBlob, getPhotoBlob } from './photoStore.js'
import { shouldSkipErrorLog } from './errorLogThrottle.js'

// Records stored here use the same camelCase field names dataStore.js's
// map* functions produce (this file *is* the shape the UI expects, not a
// raw row to be mapped) - so its typedefs are reused directly rather than
// redeclaring near-identical ones here.
/** @typedef {import('./dataStore.js').Profile} Profile */
/** @typedef {import('./dataStore.js').Group} Group */
/** @typedef {import('./dataStore.js').BetPost} BetPost */
/** @typedef {import('./dataStore.js').ManualEntry} ManualEntry */
/** @typedef {import('./dataStore.js').GroupMessage} GroupMessage */
/** @typedef {import('./dataStore.js').FixtureChatMessage} FixtureChatMessage */
/** @typedef {import('./dataStore.js').DirectMessage} DirectMessage */
/** @typedef {import('./dataStore.js').OddsAlert} OddsAlert */
/** @typedef {import('./dataStore.js').Predictor} Predictor */
/** @typedef {import('./dataStore.js').PredictorEntry} PredictorEntry */
/** @typedef {import('./dataStore.js').ErrorLog} ErrorLog */
/** @typedef {import('./dataStore.js').AdminAnalytics} AdminAnalytics */
/**
 * @typedef {object} Db
 * @property {(Profile & {referredBy: string|null, signupSource?: string|null})[]} users
 * @property {Group[]} groups
 * @property {{groupId: string, userId: string, joinedAt: string}[]} groupMembers
 * @property {BetPost[]} betPosts
 * @property {{id: string, originalBetId: string, copyingUserId: string, createdAt: string}[]} betCopies
 * @property {{id: string, betId: string, userId: string, emoji: string, createdAt: string}[]} reactions
 * @property {{id: string, betId: string, userId: string, body: string, createdAt: string}[]} comments
 * @property {ManualEntry[]} manualEntries
 * @property {{id: string, userA: string, userB: string, createdAt: string}[]} friendships
 * @property {{id: string, authorId: string, videoKey: string, durationSec: number, caption: string, tag: string|null, createdAt: string}[]} videoPosts
 * @property {{id: string, videoId: string, sharedByUserId: string, targetType: string, targetId: string, createdAt: string}[]} videoShares
 * @property {{id: string, followerId: string, followingId: string, createdAt: string}[]} follows
 * @property {GroupMessage[]} groupMessages
 * @property {{id: string, blockerId: string, blockedId: string, createdAt: string}[]} blocks
 * @property {{id: string, postId: string, reporterId: string, reason: string, createdAt: string}[]} postReports
 * @property {DirectMessage[]} directMessages
 * @property {(OddsAlert & {userId: string})[]} oddsAlerts
 * @property {{id: string, userId: string, sport: string, eventId: string, eventLabel: string, kickoff: string, createdAt: string}[]} followedFixtures
 * @property {{id: string, userId: string, sport: string, name: string, createdAt: string}[]} followedParticipants
 * @property {FixtureChatMessage[]} fixtureChatMessages
 * @property {Predictor[]} predictors
 * @property {PredictorEntry[]} predictorEntries
 * @property {ErrorLog[]} errorLogs
 * @property {{id: string, userId: string|null, message: string, page: string|null, createdAt: string}[]} suggestions
 * @property {{id: string, challengerId: string, opponentId: string, metric: 'profit'|'roi'|'pickem', startsAt: string, endsAt: string, createdAt: string}[]} challenges
 * @property {{id: string, groupId: string, name: string, metric: 'profit'|'roi', startsAt: string, endsAt: string, createdBy: string, createdAt: string}[]} groupTournaments
 */

const DB_KEY = 'betmates.db'
const SESSION_KEY = 'betmates.session'

const EMPTY_DB = {
  users: [],
  groups: [],
  groupMembers: [],
  betPosts: [],
  betCopies: [],
  reactions: [],
  comments: [],
  manualEntries: [],
  friendships: [],
  videoPosts: [],
  videoShares: [],
  follows: [],
  groupMessages: [],
  blocks: [],
  postReports: [],
  directMessages: [],
  oddsAlerts: [],
  followedFixtures: [],
  followedParticipants: [],
  fixtureChatMessages: [],
  predictors: [],
  predictorEntries: [],
  errorLogs: [],
  suggestions: [],
  challenges: [],
  groupTournaments: []
}

// Merges in any table keys added after a browser's db was first created -
// otherwise an older stored db missing e.g. `friendships` would crash the
// first time a newer function tries to read it.
/** @returns {Db} */
function readDb() {
  const raw = localStorage.getItem(DB_KEY)
  // Deep-clone the template so a fresh db (or one missing a newer table key)
  // never shares EMPTY_DB's nested arrays - a shallow spread would hand back
  // the same array reference, so pushing to e.g. db.comments would mutate the
  // template and leak those rows into the next read that falls back to it.
  const base = /** @type {Db} */ (JSON.parse(JSON.stringify(EMPTY_DB)))
  return raw ? { ...base, ...JSON.parse(raw) } : base
}

/** @param {Db} db */
function writeDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db))
}

/** @param {string} prefix @returns {string} */
function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** @template T @param {T} value @returns {Promise<T>} */
function delay(value) {
  return Promise.resolve(value)
}

// --- Auth -------------------------------------------------------------

/** @returns {Promise<Profile|null>} */
export function getSession() {
  const raw = localStorage.getItem(SESSION_KEY)
  if (!raw) return delay(null)
  return delay(syncSessionOnLoad(JSON.parse(raw)))
}

// Runs on every session load: backfills a friendCode for accounts created
// before the friends feature shipped, and strips out the demo "Jamie"/
// "Alex" seed content (see removeDemoContent) now that it's been removed -
// existing accounts that already got seeded need this cleanup, not just
// new sign-ups skipping it.
/** @param {Profile} user @returns {Profile} */
function syncSessionOnLoad(user) {
  const db = readDb()
  let changed = removeDemoContent(db)

  if (!user.friendCode) {
    const record = db.users.find((u) => u.id === user.id)
    const friendCode = Math.random().toString(36).slice(2, 8).toUpperCase()
    if (record) record.friendCode = friendCode
    user.friendCode = friendCode
    changed = true
  }

  if (changed) {
    writeDb(db)
    localStorage.setItem(SESSION_KEY, JSON.stringify(user))
  }
  return user
}

// One-time cleanup: removes the "The Lads" demo group, its bet posts/
// reactions/comments, and the bot_jamie/bot_alex accounts + friendships.
// Idempotent and cheap to call on every load - the bot-id check below
// short-circuits once a browser has already been cleaned.
/** @param {Db} db @returns {boolean} */
function removeDemoContent(db) {
  const botIds = ['bot_jamie', 'bot_alex']
  if (!db.users.some((u) => botIds.includes(u.id))) return false

  const demoGroup = db.groups.find((g) => g.inviteCode === 'DEMO01')
  if (demoGroup) {
    const demoBetIds = db.betPosts.filter((b) => b.groupId === demoGroup.id).map((b) => b.id)
    db.betPosts = db.betPosts.filter((b) => b.groupId !== demoGroup.id)
    db.reactions = db.reactions.filter((r) => !demoBetIds.includes(r.betId))
    db.comments = db.comments.filter((c) => !demoBetIds.includes(c.betId))
    db.groupMembers = db.groupMembers.filter((m) => m.groupId !== demoGroup.id)
    db.groups = db.groups.filter((g) => g.id !== demoGroup.id)
  }
  db.friendships = db.friendships.filter((f) => !botIds.includes(f.userA) && !botIds.includes(f.userB))
  db.users = db.users.filter((u) => !botIds.includes(u.id))
  return true
}

/**
 * @param {{email: string, displayName: string, dob: string, referredByCode?: string|null, signupSource?: string|null}} params
 * @returns {Promise<Profile>}
 */
export function signUp({ email, displayName, dob, referredByCode, signupSource }) {
  const age = ageFromDob(dob)
  if (age < 18) return Promise.reject(new Error('You must be 18 or older to use Slipmates.'))

  const db = readDb()
  if (db.users.some((u) => u.email === email)) {
    return Promise.reject(new Error('An account with that email already exists.'))
  }
  const referrer = referredByCode ? db.users.find((u) => u.friendCode === referredByCode.trim().toUpperCase()) : null
  const user = {
    id: uid('user'),
    email,
    displayName,
    dob,
    bookmakerPrefs: [],
    notificationPrefs: { betPosted: true, betActivity: true, betSettled: true, oddsMoved: false, kickoffReminders: false },
    friendCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
    acceptedTermsAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    isAdmin: false,
    avatarUrl: null,
    stakeLimitAmount: null,
    stakeLimitPeriod: null,
    limitBuddyId: null,
    bankrollAmount: null,
    stakingRule: null,
    streakCurrentCount: 0,
    streakLastLoggedDate: null,
    streakFreezesUsed: 0,
    selfExclusionUntil: null,
    isPremium: false,
    premiumUntil: null,
    referredBy: referrer?.id ?? null,
    signupSource: signupSource ?? null
  }
  db.users.push(user)
  writeDb(db)
  localStorage.setItem(SESSION_KEY, JSON.stringify(user))
  return delay(user)
}

/** @param {{email: string}} params @returns {Promise<Profile>} */
export function signIn({ email }) {
  const db = readDb()
  const user = db.users.find((u) => u.email === email)
  if (!user) return Promise.reject(new Error('No account found for that email.'))
  localStorage.setItem(SESSION_KEY, JSON.stringify(user))
  return delay(user)
}

/** @returns {Promise<null>} */
export function signOut() {
  localStorage.removeItem(SESSION_KEY)
  return delay(null)
}

// Mirrors netlify/functions/delete-account.js: groups this user created
// get handed to their longest-standing other member, or deleted outright
// if they were the only one in it, before the user's own rows are removed.
/** @param {string} userId @returns {Promise<true>} */
export function deleteAccount(userId) {
  const db = readDb()

  for (const group of db.groups.filter((g) => g.createdBy === userId)) {
    const others = db.groupMembers
      .filter((m) => m.groupId === group.id && m.userId !== userId)
      .sort((a, b) => new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime())
    if (others.length) {
      group.createdBy = others[0].userId
    } else {
      const betIds = db.betPosts.filter((b) => b.groupId === group.id).map((b) => b.id)
      db.betPosts = db.betPosts.filter((b) => b.groupId !== group.id)
      db.reactions = db.reactions.filter((r) => !betIds.includes(r.betId))
      db.comments = db.comments.filter((c) => !betIds.includes(c.betId))
      db.groupMessages = db.groupMessages.filter((m) => m.groupId !== group.id)
      db.groupMembers = db.groupMembers.filter((m) => m.groupId !== group.id)
      db.groups = db.groups.filter((g) => g.id !== group.id)
    }
  }

  const ownBetIds = db.betPosts.filter((b) => b.userId === userId).map((b) => b.id)
  db.groupMembers = db.groupMembers.filter((m) => m.userId !== userId)
  db.betPosts = db.betPosts.filter((b) => b.userId !== userId)
  db.betCopies = db.betCopies.filter((c) => c.copyingUserId !== userId && !ownBetIds.includes(c.originalBetId))
  db.reactions = db.reactions.filter((r) => r.userId !== userId && !ownBetIds.includes(r.betId))
  db.comments = db.comments.filter((c) => c.userId !== userId && !ownBetIds.includes(c.betId))
  db.manualEntries = db.manualEntries.filter((e) => e.userId !== userId)
  db.friendships = db.friendships.filter((f) => f.userA !== userId && f.userB !== userId)
  db.follows = db.follows.filter((f) => f.followerId !== userId && f.followingId !== userId)
  db.videoPosts = db.videoPosts.filter((v) => v.authorId !== userId)
  db.videoShares = db.videoShares.filter((s) => s.sharedByUserId !== userId)
  db.groupMessages = db.groupMessages.filter((m) => m.userId !== userId)
  db.blocks = db.blocks.filter((b) => b.blockerId !== userId && b.blockedId !== userId)
  db.postReports = db.postReports.filter((r) => r.reporterId !== userId)
  db.users = db.users.filter((u) => u.id !== userId)

  writeDb(db)
  localStorage.removeItem(SESSION_KEY)
  return delay(true)
}

/** @param {string} dob @returns {number} */
function ageFromDob(dob) {
  const birth = new Date(dob)
  if (Number.isNaN(birth.getTime())) return 0
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const m = now.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--
  return age
}

// --- Groups -------------------------------------------------------------

// Computed live from groupMembers rather than stored/incremented like the
// Supabase side's member_count trigger - local mode has no RLS problem
// forcing a stored counter (that's specifically why the trigger needs
// security definer over there), so a live count here can't drift.
/** @param {Db} db @param {string} groupId @returns {number} */
function memberCountFor(db, groupId) {
  return db.groupMembers.filter((m) => m.groupId === groupId).length
}

/** @param {Db} db @param {Group} group @returns {Group} */
function withMemberCount(db, group) {
  return { ...group, memberCount: memberCountFor(db, group.id) }
}

/** @param {string} userId @returns {Promise<Group[]>} */
export function listMyGroups(userId) {
  const db = readDb()
  const groupIds = db.groupMembers.filter((m) => m.userId === userId).map((m) => m.groupId)
  return delay(db.groups.filter((g) => groupIds.includes(g.id)).map((g) => withMemberCount(db, g)))
}

/** @param {string} groupId @returns {Promise<Group|null>} */
export function getGroup(groupId) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  return delay(group ? withMemberCount(db, group) : null)
}

/** @param {string} name @param {string} userId @returns {Promise<Group>} */
export function createGroup(name, userId) {
  const db = readDb()
  /** @type {Group} */
  const group = {
    id: uid('group'),
    name,
    inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
    createdBy: userId,
    createdAt: new Date().toISOString(),
    isDiscoverable: false,
    memberCount: 0,
    priceAmount: null,
    priceCurrency: 'gbp',
    stripeConnectAccountId: null,
    stripeConnectChargesEnabled: false
  }
  db.groups.push(group)
  db.groupMembers.push({ groupId: group.id, userId, joinedAt: group.createdAt })
  writeDb(db)
  return delay(withMemberCount(db, group))
}

/** @param {string} code @param {string} userId @returns {Promise<Group>} */
export function joinGroupByCode(code, userId) {
  const db = readDb()
  const group = db.groups.find((g) => g.inviteCode.toUpperCase() === code.trim().toUpperCase())
  if (!group) return Promise.reject(new Error('No group found with that invite code.'))
  const already = db.groupMembers.some((m) => m.groupId === group.id && m.userId === userId)
  if (!already) {
    db.groupMembers.push({ groupId: group.id, userId, joinedAt: new Date().toISOString() })
    writeDb(db)
  }
  return delay(withMemberCount(db, group))
}

/** @param {string} code @returns {Promise<Group|null>} */
export function getGroupByCode(code) {
  const db = readDb()
  const group = db.groups.find((g) => g.inviteCode.toUpperCase() === code.trim().toUpperCase())
  return delay(group ? withMemberCount(db, group) : null)
}

/** @param {string} userId @returns {Promise<Group[]>} */
export function listDiscoverableGroups(userId) {
  const db = readDb()
  const joinedIds = new Set(db.groupMembers.filter((m) => m.userId === userId).map((m) => m.groupId))
  return delay(db.groups.filter((g) => g.isDiscoverable && !joinedIds.has(g.id)).map((g) => withMemberCount(db, g)))
}

/** @param {string} groupId @param {string} userId @returns {Promise<Group>} */
export function joinGroupById(groupId, userId) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  if (!group) return Promise.reject(new Error('Group not found.'))
  const already = db.groupMembers.some((m) => m.groupId === groupId && m.userId === userId)
  if (!already) {
    db.groupMembers.push({ groupId, userId, joinedAt: new Date().toISOString() })
    writeDb(db)
  }
  return delay(withMemberCount(db, group))
}

/** @param {string} groupId @returns {Promise<{id: string, displayName: string, avatarUrl: string|null}[]>} */
export function listGroupMembers(groupId) {
  const db = readDb()
  const memberIds = db.groupMembers.filter((m) => m.groupId === groupId).map((m) => m.userId)
  return delay(
    db.users
      .filter((u) => memberIds.includes(u.id))
      .map((u) => ({
        id: u.id,
        displayName: u.displayName,
        referralCount: db.users.filter((r) => r.referredBy === u.id).length,
        avatarUrl: u.avatarUrl ?? null
      }))
  )
}

/** @param {string} groupId @param {string} userId @returns {Promise<true>} */
export function leaveGroup(groupId, userId) {
  const db = readDb()
  db.groupMembers = db.groupMembers.filter((m) => !(m.groupId === groupId && m.userId === userId))
  writeDb(db)
  return delay(true)
}

/** @param {string} groupId @param {string} name @returns {Promise<Group|null>} */
export function renameGroup(groupId, name) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  if (group) {
    group.name = name
    writeDb(db)
  }
  return delay(group ? withMemberCount(db, group) : null)
}

/** @param {string} groupId @param {string} userId @param {Blob|null} logo @returns {Promise<Group|null>} */
export function setGroupAvatar(groupId, userId, logo) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  if (!group || group.createdBy !== userId) return Promise.reject(new Error('Only the group admin can change the logo.'))
  const finish = (/** @type {string|null} */ url) => {
    group.avatarUrl = url
    writeDb(db)
    return withMemberCount(db, group)
  }
  if (!logo) return delay(finish(null))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(finish(/** @type {string} */ (reader.result)))
    reader.onerror = () => reject(new Error("Couldn't read that image."))
    reader.readAsDataURL(logo)
  })
}

/** @param {string} groupId @param {boolean} isDiscoverable @returns {Promise<Group|null>} */
export function setGroupDiscoverable(groupId, isDiscoverable) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  if (group) {
    group.isDiscoverable = isDiscoverable
    writeDb(db)
  }
  return delay(group ? withMemberCount(db, group) : null)
}

// Local mode has no real Stripe/Connect - price can still be set (so the
// owner-settings UI has something to show) but there's no way to actually
// complete a paid join without a real backend, same limitation Plus
// already has in local mode.
/** @param {string} groupId @param {number|null} amountPounds @returns {Promise<Group|null>} */
export function setGroupPrice(groupId, amountPounds) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  if (group) {
    group.priceAmount = amountPounds
    writeDb(db)
  }
  return delay(group ? withMemberCount(db, group) : null)
}

/** @param {string} _groupId @param {string} _userId @returns {Promise<null>} */
export function getGroupSubscription(_groupId, _userId) {
  return delay(null)
}

/** @param {string} _groupId @returns {Promise<{id: string, displayName: string, status: string, since: string}[]>} */
export function listGroupSubscribers(_groupId) {
  return delay([])
}

/** @param {string} groupId @param {string} memberId @param {string} requesterId @returns {Promise<true>} */
export function removeGroupMember(groupId, memberId, requesterId) {
  const db = readDb()
  const group = db.groups.find((g) => g.id === groupId)
  if (!group || group.createdBy !== requesterId) return Promise.reject(new Error('Only the group creator can remove members.'))
  db.groupMembers = db.groupMembers.filter((m) => !(m.groupId === groupId && m.userId === memberId))
  writeDb(db)
  return delay(true)
}

// --- Group chat -------------------------------------------------------

/** @param {string} groupId @returns {Promise<GroupMessage[]>} */
export function listGroupMessages(groupId) {
  const db = readDb()
  return delay(db.groupMessages.filter((m) => m.groupId === groupId).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()))
}

/** @param {string} groupId @param {string} userId @param {string} body @returns {Promise<GroupMessage>} */
export function sendGroupMessage(groupId, userId, body) {
  const db = readDb()
  const message = { id: uid('msg'), groupId, userId, body, createdAt: new Date().toISOString() }
  db.groupMessages.push(message)
  writeDb(db)
  return delay(message)
}

// --- Fixture (match-day) chat --------------------------------------------

/** @param {string} sport @param {string} eventId @returns {Promise<FixtureChatMessage[]>} */
export function listFixtureChatMessages(sport, eventId) {
  const db = readDb()
  return delay(
    db.fixtureChatMessages
      .filter((m) => m.sport === sport && m.eventId === eventId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  )
}

/**
 * @param {string} sport @param {string} eventId @param {string} userId
 * @param {string} displayName @param {string} body
 * @returns {Promise<FixtureChatMessage>}
 */
export function sendFixtureChatMessage(sport, eventId, userId, displayName, body) {
  const db = readDb()
  const message = { id: uid('fchat'), sport, eventId, userId, authorName: displayName, body, createdAt: new Date().toISOString() }
  db.fixtureChatMessages.push(message)
  writeDb(db)
  return delay(message)
}

// --- Table predictor -----------------------------------------------------

/** @param {string} groupId @returns {Promise<Predictor|null>} */
export function getPredictor(groupId) {
  const db = readDb()
  const rows = db.predictors
    .filter((p) => p.groupId === groupId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return delay(rows[0] ?? null)
}

/**
 * @param {string} groupId @param {string} userId @param {string} competition @param {string[]} participants
 * @returns {Promise<Predictor>}
 */
export function createPredictor(groupId, userId, competition, participants) {
  const db = readDb()
  const predictor = {
    id: uid('predictor'),
    groupId,
    competition,
    participants,
    createdBy: userId,
    createdAt: new Date().toISOString(),
    currentStandings: null,
    standingsUpdatedBy: null,
    standingsUpdatedAt: null
  }
  db.predictors.push(predictor)
  writeDb(db)
  return delay(predictor)
}

/** @param {string} predictorId @param {string} userId @param {string[]} standings @returns {Promise<Predictor|null>} */
export function updateStandings(predictorId, userId, standings) {
  const db = readDb()
  const predictor = db.predictors.find((p) => p.id === predictorId)
  if (predictor) {
    predictor.currentStandings = standings
    predictor.standingsUpdatedBy = userId
    predictor.standingsUpdatedAt = new Date().toISOString()
    writeDb(db)
  }
  return delay(predictor)
}

/** @param {string} predictorId @returns {Promise<PredictorEntry[]>} */
export function listPredictorEntries(predictorId) {
  const db = readDb()
  return delay(db.predictorEntries.filter((e) => e.predictorId === predictorId))
}

/** @param {string} predictorId @param {string} userId @param {string[]} predictedOrder @returns {Promise<PredictorEntry>} */
export function submitPredictorEntry(predictorId, userId, predictedOrder) {
  const db = readDb()
  let entry = db.predictorEntries.find((e) => e.predictorId === predictorId && e.userId === userId)
  const now = new Date().toISOString()
  if (entry) {
    entry.predictedOrder = predictedOrder
    entry.updatedAt = now
  } else {
    entry = { id: uid('predEntry'), predictorId, userId, predictedOrder, createdAt: now, updatedAt: now }
    db.predictorEntries.push(entry)
  }
  writeDb(db)
  return delay(entry)
}

// --- Direct messages ---------------------------------------------------

/** @param {string} userId @returns {Promise<{id: string, displayName: string, avatarUrl: string|null}|null>} */
export function getProfileById(userId) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  return delay(user ? { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl ?? null } : null)
}

/** @param {string} userId @param {string} friendId @returns {Promise<DirectMessage[]>} */
export function listDirectMessages(userId, friendId) {
  const db = readDb()
  return delay(
    db.directMessages
      .filter((m) => (m.senderId === userId && m.recipientId === friendId) || (m.senderId === friendId && m.recipientId === userId))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  )
}

/** @param {string} userId @param {string} friendId @param {string} body @returns {Promise<DirectMessage>} */
export function sendDirectMessage(userId, friendId, body) {
  const db = readDb()
  const message = { id: uid('dm'), senderId: userId, recipientId: friendId, body, createdAt: new Date().toISOString() }
  db.directMessages.push(message)
  writeDb(db)
  return delay(message)
}

// Coco/Sage proposal queues (dataStore.listSocialPosts / listIdeaProposals).
// A scheduled function + real backend populate these, so local mode has none -
// the Agent HQ dashboard just shows the agents idle, the same honest gap as
// listSeasonResults returning [].
/** @returns {Promise<any[]>} */
export function listSocialPosts() {
  return delay([])
}
/** @returns {Promise<any[]>} */
export function listIdeaProposals() {
  return delay([])
}
// The Agent HQ controls need the real backend (a service-role endpoint) - there
// are no agent proposals in local mode anyway, so this is never reached in
// practice; it just answers honestly rather than pretending to act.
/** @param {{ kind: string, id: string, action: string }} _input @returns {Promise<{ok: boolean, message: string}>} */
export function agentAction(_input) {
  return delay({ ok: false, message: 'Agent controls need the live backend.' })
}
// Agent HQ on/off switches - no agents run in local mode, so there's nothing to
// toggle; report all-enabled (empty list) and no-op a set.
/** @returns {Promise<{key: string, enabled: boolean}[]>} */
export function listAgentSettings() {
  return delay([])
}
/** @param {string} _key @param {boolean} _enabled @returns {Promise<{ok: boolean, key: string, enabled: boolean}>} */
export function setAgentEnabled(_key, _enabled) {
  return delay({ ok: false, key: _key, enabled: _enabled })
}
// "Run now" needs the real backend (the agent's scheduled handler) - nothing to
// run in local mode.
/** @param {string} _key @returns {Promise<{ok: boolean, key: string, result: any}>} */
export function agentRun(_key) {
  return delay({ ok: false, key: _key, result: {} })
}
// The live control-room feed reads server-only tables with the service-role key,
// so local mode has nothing real to show: honest empty feeds and every
// integration reported unconfigured (no server env here). The room still renders
// - the watch agents just say they have no live feed, same honest gap as above.
/** @returns {Promise<{feeds: Record<string, {doing: any[], watching: any[], lastActivity: string|null}>, health: Record<string, {name: string, ok: boolean}[]>}>} */
export function getAgentHqFeed() {
  const empty = { doing: [], watching: [], lastActivity: null }
  const off = (...names) => names.map((name) => ({ name, ok: false }))
  return delay({
    feeds: { dex: empty, mira: empty, nova: empty, priya: empty, bea: empty },
    health: {
      coco: off('Discord bot'),
      sage: off('Discord bot', 'Anthropic key', 'GitHub issues'),
      dex: off('Discord webhook', 'Odds API'),
      mira: off('Discord webhook', 'Odds API'),
      nova: off('Discord webhook', 'Odds API'),
      priya: off('Discord webhook'),
      bea: off('Discord webhook')
    }
  })
}

/**
 * @param {string} userId
 * @returns {Promise<{friendId: string, lastBody: string, lastAt: string, lastFromFriend: boolean, friendName: string, friendAvatarUrl: string|null}[]>}
 */
export function listConversations(userId) {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, { displayName: u.displayName, avatarUrl: u.avatarUrl ?? null }]))
  const sorted = [...db.directMessages]
    .filter((m) => m.senderId === userId || m.recipientId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  /** @type {Map<string, {friendId: string, lastBody: string, lastAt: string, lastFromFriend: boolean}>} */
  const byFriend = new Map()
  for (const m of sorted) {
    const friendId = m.senderId === userId ? m.recipientId : m.senderId
    if (!byFriend.has(friendId)) {
      byFriend.set(friendId, { friendId, lastBody: m.body, lastAt: m.createdAt, lastFromFriend: m.senderId === friendId })
    }
  }
  return delay(
    [...byFriend.values()]
      .map((c) => ({ ...c, friendName: names[c.friendId]?.displayName ?? 'Someone', friendAvatarUrl: names[c.friendId]?.avatarUrl ?? null }))
      .sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime())
  )
}

// --- Bet posts ------------------------------------------------------------

/** @param {string} groupId @returns {Promise<BetPost[]>} */
export function listBetPosts(groupId) {
  const db = readDb()
  return delay(
    db.betPosts
      .filter((b) => b.groupId === groupId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  )
}

/**
 * @param {{groupId: string|null, userId: string, sport: string, marketType: string, selections: any[], stake: number|null, stakeHidden?: boolean, potentialReturn: number|null, visibility?: 'group'|'public', caption?: string|null, photoUrl?: string|null, videoUrl?: string|null, tag?: string|null}} post
 * @returns {Promise<BetPost>}
 */
export function createBetPost(post) {
  const db = readDb()
  /** @type {BetPost} */
  const record = {
    id: uid('bet'),
    status: 'open',
    settledBy: null,
    createdAt: new Date().toISOString(),
    settledAt: null,
    outcomes: null,
    stakeHidden: false,
    visibility: 'group',
    caption: null,
    photoUrl: null,
    videoUrl: null,
    tag: null,
    autoHidden: false,
    ...post
  }
  db.betPosts.push(record)
  writeDb(db)
  bumpDailyStreak(post.userId)
  return delay(record)
}

// Mirrors dataStore.js's uploadPostPhoto/getPostPhotoUrl - IndexedDB via
// photoStore.js instead of Supabase Storage, same local-only limit as
// uploadVideoBlob/getVideoPlaybackUrl below (a photo attached in local
// mode won't sync anywhere either).
/** @param {string} userId @param {Blob} blob @returns {Promise<string>} */
export async function uploadPostPhoto(userId, blob) {
  const photoKey = `photo_${userId}_${Date.now()}`
  await savePhotoBlob(photoKey, blob)
  return photoKey
}

/** @param {string} photoKey @returns {Promise<string|null>} */
export async function getPostPhotoUrl(photoKey) {
  const blob = await getPhotoBlob(photoKey)
  return blob ? URL.createObjectURL(blob) : null
}

// Mirrors dataStore.js's uploadPostVideo/getPostVideoUrl - reuses
// videoStore.js's IndexedDB store (same 'clips' object store the Tips
// feed's own video blobs live in) since it's already a generic
// string-keyed blob store; the `postvideo_` prefix is all that
// distinguishes a bet_posts video from a Tips clip in there.
/** @param {string} userId @param {Blob} blob @returns {Promise<string>} */
export async function uploadPostVideo(userId, blob) {
  const videoKey = `postvideo_${userId}_${Date.now()}`
  await saveVideoBlob(videoKey, blob)
  return videoKey
}

/** @param {string} videoKey @returns {Promise<string|null>} */
export async function getPostVideoUrl(videoKey) {
  const blob = await getVideoBlob(videoKey)
  return blob ? URL.createObjectURL(blob) : null
}

// Mirrors dataStore.js's bumpDailyStreak - same computeStreakTransition
// state machine, just reading/writing the local user record instead of a
// Supabase row. Never throws (see the try/catch), matching the "a failure
// here should never break the bet save" rule the Supabase twin follows.
export function bumpDailyStreak(userId) {
  try {
    const db = readDb()
    const user = db.users.find((u) => u.id === userId)
    if (!user) return
    const today = new Date().toISOString().slice(0, 10)
    const freezesAvailable = freezesGranted(user.createdAt) - (user.streakFreezesUsed ?? 0)
    const transition = computeStreakTransition({
      currentCount: user.streakCurrentCount ?? 0,
      lastLoggedDate: user.streakLastLoggedDate ?? null,
      freezesAvailable,
      today
    })
    if (!transition.changed) return
    user.streakCurrentCount = transition.currentCount
    user.streakLastLoggedDate = transition.lastLoggedDate
    user.streakFreezesUsed = (user.streakFreezesUsed ?? 0) + (transition.freezeConsumed ? 1 : 0)
    writeDb(db)
  } catch {
    // Best-effort - see comment above.
  }
}

/**
 * @param {string} betId @param {'open'|'won'|'lost'|'void'} status
 * @param {number} [potentialReturnOverride] @param {any[]} [outcomes]
 * @param {'auto'|'author'} [by] mirrors the server's stamp: the settler passes 'auto', a poster marking it by hand is 'author'
 * @returns {Promise<BetPost>}
 */
export function updateBetStatus(betId, status, potentialReturnOverride, outcomes, by = 'author') {
  const db = readDb()
  const post = db.betPosts.find((b) => b.id === betId)
  if (!post) return Promise.reject(new Error('Bet not found.'))
  if (post.status === 'open' && status !== 'open') post.settledBy = by
  post.status = status
  post.settledAt = ['won', 'lost', 'void'].includes(status) ? new Date().toISOString() : null
  if (potentialReturnOverride !== undefined) post.potentialReturn = potentialReturnOverride
  if (outcomes !== undefined) post.outcomes = outcomes
  writeDb(db)
  return delay(post)
}

/** @param {string} userId @returns {Promise<BetPost[]>} */
export function listBetPostsByUser(userId) {
  const db = readDb()
  return delay(db.betPosts.filter((b) => b.userId === userId))
}

// Mirrors dataStore.js's Supabase version, including the status === 'open'
// restriction (enforced there by RLS) - kept here too so the no-backend
// path behaves the same way, not just whatever the UI happens to allow.
/**
 * @param {string} betId
 * @param {{stake: number|null, stakeHidden?: boolean, potentialReturn: number|null}} params
 * @returns {Promise<BetPost>}
 */
export function updateBetPost(betId, { stake, stakeHidden, potentialReturn }) {
  const db = readDb()
  const post = db.betPosts.find((b) => b.id === betId)
  if (!post) return Promise.reject(new Error('Bet not found.'))
  if (post.status !== 'open') return Promise.reject(new Error("Couldn't update this bet - it may already be settled."))
  post.stake = stake
  post.stakeHidden = stakeHidden
  post.potentialReturn = potentialReturn
  writeDb(db)
  return delay(post)
}

/** @param {string} betId @returns {Promise<true>} */
export function deleteBetPost(betId) {
  const db = readDb()
  const post = db.betPosts.find((b) => b.id === betId)
  if (!post) return Promise.reject(new Error('Bet not found.'))
  if (post.status !== 'open') return Promise.reject(new Error("Couldn't delete this bet - it may already be settled."))
  db.betPosts = db.betPosts.filter((b) => b.id !== betId)
  db.reactions = db.reactions.filter((r) => r.betId !== betId)
  db.comments = db.comments.filter((c) => c.betId !== betId)
  writeDb(db)
  return delay(true)
}

// Public timeline: bet_posts with visibility 'public', postable by anyone
// regardless of group membership (see BetBuilderSheet's "Post publicly").
// Author names are resolved against every user, not just group members,
// since a public post can come from - and be seen by - anyone.
/** @param {string} [viewerId] @returns {Promise<(BetPost & {authorName: string, authorCode: string|null, authorAvatarUrl: string|null})[]>} */
export function listPublicFeed(viewerId) {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  const codes = Object.fromEntries(db.users.map((u) => [u.id, u.friendCode ?? null]))
  const avatars = Object.fromEntries(db.users.map((u) => [u.id, u.avatarUrl ?? null]))
  const blockedIds = viewerId ? db.blocks.filter((b) => b.blockerId === viewerId).map((b) => b.blockedId) : []
  // Mirrors schema.sql's "anyone signed in can read public bet posts" -
  // an auto-hidden post stays visible to its own author (and an admin
  // viewer) but drops out of everyone else's feed, same as the real RLS
  // policy for the Supabase-backed path.
  const viewerIsAdmin = db.users.find((u) => u.id === viewerId)?.isAdmin ?? false
  return delay(
    db.betPosts
      .filter((b) => b.visibility === 'public' && !blockedIds.includes(b.userId))
      .filter((b) => !b.autoHidden || b.userId === viewerId || viewerIsAdmin)
      .map((b) => ({
        ...b,
        authorName: names[b.userId] ?? 'Someone',
        authorCode: codes[b.userId] ?? null,
        authorAvatarUrl: avatars[b.userId] ?? null
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  )
}

// --- Reactions & comments ------------------------------------------------

/**
 * @param {string} betId @param {string} userId @param {string} emoji
 * @returns {Promise<{action: 'added'|'removed', reaction: import('./dataStore.js').Reaction}>}
 */
export function toggleReaction(betId, userId, emoji) {
  const db = readDb()
  const idx = db.reactions.findIndex((r) => r.betId === betId && r.userId === userId && r.emoji === emoji)
  if (idx >= 0) {
    const [reaction] = db.reactions.splice(idx, 1)
    writeDb(db)
    return delay({ action: 'removed', reaction })
  }
  const reaction = { id: uid('reaction'), betId, userId, emoji, createdAt: new Date().toISOString() }
  db.reactions.push(reaction)
  writeDb(db)
  return delay({ action: 'added', reaction })
}

/** @param {string} betId @returns {Promise<any[]>} */
export function listReactions(betId) {
  const db = readDb()
  return delay(db.reactions.filter((r) => r.betId === betId))
}

/** @param {string} betId @param {string} userId @param {string} body @returns {Promise<any>} */
export function addComment(betId, userId, body) {
  const db = readDb()
  const comment = { id: uid('comment'), betId, userId, body, createdAt: new Date().toISOString() }
  db.comments.push(comment)
  writeDb(db)
  return delay(comment)
}

/** @param {string} betId @returns {Promise<any[]>} */
export function listComments(betId) {
  const db = readDb()
  return delay(db.comments.filter((c) => c.betId === betId).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()))
}

/** @param {string} commentId @returns {Promise<string>} */
export function deleteComment(commentId) {
  const db = readDb()
  db.comments = db.comments.filter((c) => c.id !== commentId)
  writeDb(db)
  return delay(commentId)
}

/** @param {string[]} betIds @param {string} excludeUserId @returns {Promise<any[]>} */
export function listRecentCommentsOnPosts(betIds, excludeUserId) {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  const betIdSet = new Set(betIds)
  return delay(
    db.comments
      .filter((c) => betIdSet.has(c.betId) && c.userId !== excludeUserId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50)
      .map((c) => ({ id: c.id, betId: c.betId, userId: c.userId, name: names[c.userId] ?? 'Someone', body: c.body, createdAt: c.createdAt }))
  )
}

/** @param {string[]} betIds @param {string} excludeUserId @returns {Promise<any[]>} */
export function listRecentReactionsOnPosts(betIds, excludeUserId) {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  const betIdSet = new Set(betIds)
  return delay(
    db.reactions
      .filter((r) => betIdSet.has(r.betId) && r.userId !== excludeUserId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50)
      .map((r) => ({ id: r.id, betId: r.betId, userId: r.userId, name: names[r.userId] ?? 'Someone', emoji: r.emoji, createdAt: r.createdAt }))
  )
}

// --- Bet copies (engagement tracking) -------------------------------------

/** @param {string} originalBetId @param {string} copyingUserId @returns {Promise<any>} */
export function recordBetCopy(originalBetId, copyingUserId) {
  const db = readDb()
  const copy = { id: uid('copy'), originalBetId, copyingUserId, createdAt: new Date().toISOString() }
  db.betCopies.push(copy)
  writeDb(db)
  return delay(copy)
}

/** @param {string} betId @returns {Promise<any[]>} */
export function listBetCopies(betId) {
  const db = readDb()
  return delay(db.betCopies.filter((c) => c.originalBetId === betId))
}

// --- Tracker ---------------------------------------------------------------

/** @param {string} userId @returns {Promise<ManualEntry[]>} */
export function listManualEntries(userId) {
  const db = readDb()
  return delay(db.manualEntries.filter((e) => e.userId === userId))
}

/**
 * @param {{userId: string, sport: string, marketType: string, selections: any[], stake: number|null, potentialReturn: number|null}} entry
 * @returns {Promise<ManualEntry>}
 */
export function addManualEntry(entry) {
  const db = readDb()
  /** @type {ManualEntry} */
  const record = { id: uid('manual'), createdAt: new Date().toISOString(), status: 'open', settledAt: null, outcomes: null, ...entry }
  db.manualEntries.push(record)
  writeDb(db)
  bumpDailyStreak(entry.userId)
  return delay(record)
}

/**
 * @param {string} entryId @param {'open'|'won'|'lost'|'void'} status
 * @param {number} [potentialReturnOverride] @param {any[]} [outcomes]
 * @returns {Promise<ManualEntry>}
 */
export function updateManualEntryStatus(entryId, status, potentialReturnOverride, outcomes) {
  const db = readDb()
  const entry = db.manualEntries.find((e) => e.id === entryId)
  if (!entry) return Promise.reject(new Error('Entry not found.'))
  entry.status = status
  entry.settledAt = ['won', 'lost', 'void'].includes(status) ? new Date().toISOString() : null
  if (potentialReturnOverride !== undefined) entry.potentialReturn = potentialReturnOverride
  if (outcomes !== undefined) entry.outcomes = outcomes
  writeDb(db)
  return delay(entry)
}

/** @param {string} entryId @param {{stake: number|null, potentialReturn: number|null}} params @returns {Promise<ManualEntry>} */
export function updateManualEntry(entryId, { stake, potentialReturn }) {
  const db = readDb()
  const entry = db.manualEntries.find((e) => e.id === entryId)
  if (!entry) return Promise.reject(new Error('Entry not found.'))
  if (entry.status !== 'open') return Promise.reject(new Error("Couldn't update this entry - it may already be settled."))
  entry.stake = stake
  entry.potentialReturn = potentialReturn
  writeDb(db)
  return delay(entry)
}

/** @param {string} entryId @returns {Promise<true>} */
export function deleteManualEntry(entryId) {
  const db = readDb()
  const entry = db.manualEntries.find((e) => e.id === entryId)
  if (!entry) return Promise.reject(new Error('Entry not found.'))
  if (entry.status !== 'open') return Promise.reject(new Error("Couldn't delete this entry - it may already be settled."))
  db.manualEntries = db.manualEntries.filter((e) => e.id !== entryId)
  writeDb(db)
  return delay(true)
}

// --- Account -----------------------------------------------------------

/** @param {string} userId @param {string} displayName @returns {Promise<string>} */
export function updateDisplayName(userId, displayName) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.displayName = displayName
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.displayName = displayName
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay(displayName)
}

/** @param {string} userId @param {string[]} prefs @returns {Promise<string[]>} */
export function updateBookmakerPrefs(userId, prefs) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.bookmakerPrefs = prefs
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.bookmakerPrefs = prefs
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay(prefs)
}

/** @param {string} userId @param {Profile['notificationPrefs']} prefs @returns {Promise<Profile['notificationPrefs']>} */
export function updateNotificationPrefs(userId, prefs) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.notificationPrefs = prefs
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.notificationPrefs = prefs
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay(prefs)
}

/**
 * @param {string} userId @param {{amount: number|null, period: string|null}} params
 * @returns {Promise<{amount: number|null, period: string|null}>}
 */
export function updateStakeLimit(userId, { amount, period }) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.stakeLimitAmount = amount
    user.stakeLimitPeriod = period
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.stakeLimitAmount = amount
      sessionUser.stakeLimitPeriod = period
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay({ amount, period })
}

/** @param {string} userId @param {string} until @returns {Promise<string>} */
export function updateSelfExclusion(userId, until) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.selfExclusionUntil = until
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.selfExclusionUntil = until
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay(until)
}

/** @param {string} userId @param {string|null} buddyId @returns {Promise<string|null>} */
export function updateLimitBuddy(userId, buddyId) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.limitBuddyId = buddyId
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.limitBuddyId = buddyId
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay(buddyId)
}

/**
 * @param {string} userId @param {{bankrollAmount: number|null, stakingRule: {type: 'flat'|'percent', value: number}|null}} params
 * @returns {Promise<{bankrollAmount: number|null, stakingRule: {type: 'flat'|'percent', value: number}|null}>}
 */
export function updateStakingPlan(userId, { bankrollAmount, stakingRule }) {
  const db = readDb()
  const user = db.users.find((u) => u.id === userId)
  if (user) {
    user.bankrollAmount = bankrollAmount
    user.stakingRule = stakingRule
    writeDb(db)
  }
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    const sessionUser = JSON.parse(session)
    if (sessionUser.id === userId) {
      sessionUser.bankrollAmount = bankrollAmount
      sessionUser.stakingRule = stakingRule
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
    }
  }
  return delay({ bankrollAmount, stakingRule })
}

// No real object storage in local mode - reads the file as a data URL and
// stores that directly, which is fine at avatar-sized files but would bloat
// localStorage fast at any real size. Fine for dev-mode clicking around;
// the Supabase-backed uploadAvatar in dataStore.js is what production uses.
/** @param {string} userId @param {File} file @returns {Promise<string>} */
export function uploadAvatar(userId, file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      // readAsDataURL always yields a string result (the other FileReader
      // read modes are what can produce an ArrayBuffer) - the DOM lib's
      // .result type covers every read method generically, not just this one.
      const url = /** @type {string} */ (reader.result)
      const db = readDb()
      const user = db.users.find((u) => u.id === userId)
      if (user) {
        user.avatarUrl = url
        writeDb(db)
      }
      const session = localStorage.getItem(SESSION_KEY)
      if (session) {
        const sessionUser = JSON.parse(session)
        if (sessionUser.id === userId) {
          sessionUser.avatarUrl = url
          localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
        }
      }
      resolve(url)
    }
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.readAsDataURL(file)
  })
}

/** @param {string} userId @returns {Promise<{total: number, bySource: Record<string, number>}>} */
export function referralBreakdown(userId) {
  const referred = readDb().users.filter((u) => u.referredBy === userId)
  /** @type {Record<string, number>} */
  const bySource = {}
  for (const u of referred) if (u.signupSource) bySource[u.signupSource] = (bySource[u.signupSource] ?? 0) + 1
  return delay({ total: referred.length, bySource })
}

/** @param {string} userId @returns {Promise<number>} */
export function countReferrals(userId) {
  const db = readDb()
  return delay(db.users.filter((u) => u.referredBy === userId).length)
}

// Local mode has no odds-snapshot job (that runs server-side on a schedule -
// netlify/functions/odds-snapshot.js), so there are no closing lines to compare
// against: real Closing Line Value just isn't available offline and the Tracker
// falls back to device-local line value. Empty map, shaped like the Supabase
// twin in dataStore.js.
/** @param {string[]} _fixtureIds @returns {Promise<Record<string, number>>} */
export function getClosingLines(_fixtureIds) {
  return delay({})
}

// Same reasoning as getClosingLines above - no snapshot job in local mode,
// so no history exists to show a sharp-money badge from either.
/** @param {string} _fixtureId @returns {Promise<Record<string, {odds: number, fetchedAt: string}[]>>} */
export function getOddsSnapshotSeries(_fixtureId) {
  return delay({})
}

// No local equivalent of season-rollover.js (a scheduled function needs a
// real backend) - past seasons just never accumulate in local mode, same
// honest gap as other scheduled jobs never running locally.
/** @param {string} _groupId @returns {Promise<{period: string, winnerUserId: string|null, winnerName: string, profit: number, roi: number|null, winRate: number|null, settledCount: number, clvWinnerUserId: string|null, clvWinnerName: string|null, clvAvgPct: number|null, clvBeatRate: number|null, clvSample: number|null}[]>} */
export function listSeasonResults(_groupId) {
  return delay([])
}

// --- Push subscriptions -------------------------------------------------
// No server to send a push from in local mode - the real subscribe/permission
// flow in src/lib/push.js still runs, this just has nowhere to persist it.

/** @param {string} _userId @param {PushSubscription} _subscription @returns {Promise<null>} */
export function savePushSubscription(_userId, _subscription) {
  return delay(null)
}

/** @param {string} _endpoint @returns {Promise<null>} */
export function deletePushSubscription(_endpoint) {
  return delay(null)
}

// --- Odds target alerts -------------------------------------------------
// No scheduled function runs against localStorage, so these save/list/
// delete like anything else but never actually fire - matches the app's
// usual "fully clickable without a real backend" rule even though the
// checking half of the feature has nowhere to run here.

/**
 * @param {string} userId
 * @param {{sport: string, eventId: string, eventLabel: string, kickoff: string, marketKey?: string, marketLabel: string, outcomeName?: string, selectionLabel: string, targetDecimal: number}} alert
 * @returns {Promise<OddsAlert & {userId: string}>}
 */
export function createOddsAlert(userId, alert) {
  const db = readDb()
  const record = { id: uid('alert'), userId, createdAt: new Date().toISOString(), triggeredAt: null, ...alert }
  db.oddsAlerts.push(record)
  writeDb(db)
  return delay(record)
}

/** @param {string} userId @returns {Promise<(OddsAlert & {userId: string})[]>} */
export function listMyOddsAlerts(userId) {
  const db = readDb()
  return delay(db.oddsAlerts.filter((a) => a.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))
}

/** @param {string} alertId @returns {Promise<null>} */
export function deleteOddsAlert(alertId) {
  const db = readDb()
  db.oddsAlerts = db.oddsAlerts.filter((a) => a.id !== alertId)
  writeDb(db)
  return delay(null)
}

/** @param {string} userId @param {{sport: string, eventId: string, eventLabel: string, kickoff: string}} follow @returns {Promise<null>} */
export function followFixture(userId, follow) {
  const db = readDb()
  /** @param {{userId: string, sport: string, eventId: string}} f */
  const key = (f) => `${f.userId}|${f.sport}|${f.eventId}`
  db.followedFixtures = db.followedFixtures.filter((f) => key(f) !== `${userId}|${follow.sport}|${follow.eventId}`)
  db.followedFixtures.push({ id: uid('follow'), userId, ...follow, createdAt: new Date().toISOString() })
  writeDb(db)
  return delay(null)
}

/** @param {string} userId @param {string} sport @param {string} eventId @returns {Promise<null>} */
export function unfollowFixture(userId, sport, eventId) {
  const db = readDb()
  db.followedFixtures = db.followedFixtures.filter((f) => !(f.userId === userId && f.sport === sport && f.eventId === eventId))
  writeDb(db)
  return delay(null)
}

/** @param {string} userId @param {string} sport @param {string} eventId @returns {Promise<boolean>} */
export function isFollowingFixture(userId, sport, eventId) {
  const db = readDb()
  return delay(db.followedFixtures.some((f) => f.userId === userId && f.sport === sport && f.eventId === eventId))
}

// --- Followed teams/players ---------------------------------------------

/** @param {string} userId @param {string} sport @param {string} name @returns {Promise<null>} */
export function followParticipant(userId, sport, name) {
  const db = readDb()
  db.followedParticipants = db.followedParticipants.filter((p) => !(p.userId === userId && p.sport === sport && p.name === name))
  db.followedParticipants.push({ id: uid('followp'), userId, sport, name, createdAt: new Date().toISOString() })
  writeDb(db)
  return delay(null)
}

/** @param {string} userId @param {string} sport @param {string} name @returns {Promise<null>} */
export function unfollowParticipant(userId, sport, name) {
  const db = readDb()
  db.followedParticipants = db.followedParticipants.filter((p) => !(p.userId === userId && p.sport === sport && p.name === name))
  writeDb(db)
  return delay(null)
}

/** @param {string} userId @returns {Promise<{sport: string, name: string}[]>} */
export function listFollowedParticipants(userId) {
  const db = readDb()
  return delay(db.followedParticipants.filter((p) => p.userId === userId).map((p) => ({ sport: p.sport, name: p.name })))
}

// --- Friends ----------------------------------------------------------
// Adding by code connects instantly (no request/accept step), matching
// the same low-friction pattern as group invite codes.

/** @param {string} code @param {string} userId @returns {Promise<{id: string, displayName: string}>} */
/** @param {string} code @returns {Promise<{id: string, displayName: string}|null>} */
export function getProfileByFriendCode(code) {
  const db = readDb()
  const target = db.users.find((u) => u.friendCode === code.trim().toUpperCase())
  return delay(target ? { id: target.id, displayName: target.displayName } : null)
}

export function addFriendByCode(code, userId) {
  const db = readDb()
  const target = db.users.find((u) => u.friendCode === code.trim().toUpperCase())
  if (!target) return Promise.reject(new Error('No one found with that code.'))
  if (target.id === userId) return Promise.reject(new Error("That's your own code."))
  const already = db.friendships.some(
    (f) => (f.userA === userId && f.userB === target.id) || (f.userA === target.id && f.userB === userId)
  )
  if (already) return Promise.reject(new Error(`You and ${target.displayName} are already friends.`))
  db.friendships.push({ id: uid('friend'), userA: userId, userB: target.id, createdAt: new Date().toISOString() })
  writeDb(db)
  return delay({ id: target.id, displayName: target.displayName })
}

/** @param {string} userId @param {string} otherId @returns {Promise<boolean>} */
export function isFriend(userId, otherId) {
  const db = readDb()
  return delay(db.friendships.some((f) => (f.userA === userId && f.userB === otherId) || (f.userA === otherId && f.userB === userId)))
}

// addFriendByCode minus the code-resolution step, for internal contexts
// (a group member, a comment author) where the caller already has the
// person's real id but never had a friend code to type in.
/** @param {string} userId @param {string} otherId @returns {Promise<{id: string, displayName: string}>} */
export function addFriend(userId, otherId) {
  const db = readDb()
  if (otherId === userId) return Promise.reject(new Error("That's you."))
  const target = db.users.find((u) => u.id === otherId)
  if (!target) return Promise.reject(new Error('User not found.'))
  const already = db.friendships.some((f) => (f.userA === userId && f.userB === otherId) || (f.userA === otherId && f.userB === userId))
  if (already) return Promise.reject(new Error(`You and ${target.displayName} are already friends.`))
  db.friendships.push({ id: uid('friend'), userA: userId, userB: otherId, createdAt: new Date().toISOString() })
  writeDb(db)
  return delay({ id: target.id, displayName: target.displayName })
}

/** @param {string} userId @returns {Promise<{id: string, displayName: string}[]>} */
export function listFriends(userId) {
  const db = readDb()
  const friendIds = db.friendships
    .filter((f) => f.userA === userId || f.userB === userId)
    .map((f) => (f.userA === userId ? f.userB : f.userA))
  return delay(db.users.filter((u) => friendIds.includes(u.id)).map((u) => ({ id: u.id, displayName: u.displayName })))
}

/** @param {string} userId @param {string} friendId @returns {Promise<{id: string, challengerId: string, opponentId: string, metric: 'profit'|'roi'|'pickem', startsAt: string, endsAt: string, createdAt: string}[]>} */
export function listChallengesBetween(userId, friendId) {
  const db = readDb()
  return delay(
    db.challenges
      .filter(
        (c) =>
          (c.challengerId === userId && c.opponentId === friendId) || (c.challengerId === friendId && c.opponentId === userId)
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  )
}

/** @param {{challengerId: string, opponentId: string, metric: 'profit'|'roi'|'pickem', days: number}} entry */
export function createChallenge({ challengerId, opponentId, metric, days }) {
  const db = readDb()
  const startsAt = new Date()
  const endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000)
  const challenge = {
    id: uid('challenge'),
    challengerId,
    opponentId,
    metric,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    createdAt: startsAt.toISOString()
  }
  db.challenges.push(challenge)
  writeDb(db)
  return delay(challenge)
}

/** @param {string} groupId @returns {Promise<{id: string, groupId: string, name: string, metric: 'profit'|'roi', startsAt: string, endsAt: string, createdBy: string, createdAt: string}[]>} */
export function listGroupTournaments(groupId) {
  const db = readDb()
  return delay(
    db.groupTournaments
      .filter((t) => t.groupId === groupId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  )
}

/** @param {{groupId: string, name: string, metric: 'profit'|'roi', days?: number, startsAt?: string, endsAt?: string, createdBy: string}} entry */
export function createGroupTournament({ groupId, name, metric, days, startsAt: fixedStart, endsAt: fixedEnd, createdBy }) {
  const db = readDb()
  const startsAt = fixedStart ? new Date(fixedStart) : new Date()
  const endsAt = fixedEnd ? new Date(fixedEnd) : new Date(startsAt.getTime() + (days ?? 14) * 24 * 60 * 60 * 1000)
  const tournament = {
    id: uid('tournament'),
    groupId,
    name,
    metric,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    createdBy,
    createdAt: startsAt.toISOString()
  }
  db.groupTournaments.push(tournament)
  writeDb(db)
  return delay(tournament)
}

// --- Video tips ----------------------------------------------------------
// No Storage backend locally, so bytes stay in IndexedDB (videoStore.js) -
// the videoKey below is just an arbitrary local key, never a real path.

/** @param {string} userId @param {Blob} blob @returns {Promise<string>} */
export async function uploadVideoBlob(userId, blob) {
  const videoKey = `video_${userId}_${Date.now()}`
  await saveVideoBlob(videoKey, blob)
  return videoKey
}

/** @param {string} videoKey @returns {Promise<string|null>} */
export async function getVideoPlaybackUrl(videoKey) {
  const blob = await getVideoBlob(videoKey)
  return blob ? URL.createObjectURL(blob) : null
}

/**
 * @param {{authorId: string, videoKey: string, durationSec: number, caption: string, tag?: string}} params
 * @returns {Promise<{id: string, authorId: string, videoKey: string, durationSec: number, caption: string, tag: string|null, createdAt: string}>}
 */
export function createVideoPost({ authorId, videoKey, durationSec, caption, tag }) {
  const db = readDb()
  const post = {
    id: uid('video'),
    authorId,
    videoKey,
    durationSec,
    caption,
    tag: tag || null,
    createdAt: new Date().toISOString()
  }
  db.videoPosts.push(post)
  writeDb(db)
  return delay(post)
}

/**
 * @param {string} userId
 * @returns {Promise<{id: string, authorId: string, videoKey: string, durationSec: number, caption: string, tag: string|null, createdAt: string, authorName: string}[]>}
 */
export async function listFriendsFeed(userId) {
  const db = readDb()
  const friends = await listFriends(userId)
  const authorIds = new Set([userId, ...friends.map((f) => f.id)])
  const names = Object.fromEntries(db.users.filter((u) => authorIds.has(u.id)).map((u) => [u.id, u.displayName]))
  return db.videoPosts
    .filter((v) => authorIds.has(v.authorId))
    .map((v) => ({ ...v, authorName: names[v.authorId] ?? 'Someone' }))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

/** @param {string} videoId @param {string} sharedByUserId @param {{type: string, id: string}} target @returns {Promise<any>} */
export function shareVideo(videoId, sharedByUserId, target) {
  const db = readDb()
  const video = db.videoPosts.find((v) => v.id === videoId)
  if (!video) return Promise.reject(new Error('Video not found.'))
  const share = {
    id: uid('share'),
    videoId,
    sharedByUserId,
    targetType: target.type,
    targetId: target.id,
    createdAt: new Date().toISOString()
  }
  db.videoShares.push(share)
  writeDb(db)
  return delay(share)
}

/** @param {Db} db @param {Db['videoShares']} shares */
function resolveShares(db, shares) {
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  return shares
    .map((share) => {
      const video = db.videoPosts.find((v) => v.id === share.videoId)
      if (!video) return null
      return {
        ...video,
        authorName: names[video.authorId] ?? 'Someone',
        sharedByName: names[share.sharedByUserId] ?? 'Someone',
        sharedAt: share.createdAt
      }
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.sharedAt).getTime() - new Date(a.sharedAt).getTime())
}

/** @param {string} userId @returns {Promise<ReturnType<typeof resolveShares>>} */
export function listSharedWithMe(userId) {
  const db = readDb()
  const shares = db.videoShares.filter((s) => s.targetType === 'friend' && s.targetId === userId)
  return delay(resolveShares(db, shares))
}

/** @param {string} groupId @returns {Promise<ReturnType<typeof resolveShares>>} */
export function listSharedInGroup(groupId) {
  const db = readDb()
  const shares = db.videoShares.filter((s) => s.targetType === 'group' && s.targetId === groupId)
  return delay(resolveShares(db, shares))
}

// --- Follows ---------------------------------------------------------------
// One-way, unlike friendships: following someone doesn't require them to
// follow back, matching the public-feed "follow whoever's picks you like"
// model rather than the mutual-connect model friends/groups use.

/** @param {string} userId @param {string} targetId @returns {Promise<true>} */
export function followUser(userId, targetId) {
  const db = readDb()
  if (targetId === userId) return Promise.reject(new Error("You can't follow yourself."))
  const already = db.follows.some((f) => f.followerId === userId && f.followingId === targetId)
  if (!already) {
    db.follows.push({ id: uid('follow'), followerId: userId, followingId: targetId, createdAt: new Date().toISOString() })
    writeDb(db)
  }
  return delay(true)
}

/** @param {string} userId @param {string} targetId @returns {Promise<true>} */
export function unfollowUser(userId, targetId) {
  const db = readDb()
  db.follows = db.follows.filter((f) => !(f.followerId === userId && f.followingId === targetId))
  writeDb(db)
  return delay(true)
}

/** @param {string} userId @returns {Promise<string[]>} */
export function listFollowing(userId) {
  const db = readDb()
  const ids = db.follows.filter((f) => f.followerId === userId).map((f) => f.followingId)
  return delay(ids)
}

/** @param {string} userId @returns {Promise<number>} */
export function getFollowerCount(userId) {
  const db = readDb()
  const count = db.follows.filter((f) => f.followingId === userId).length
  return delay(count)
}

// --- Blocks & reports ----------------------------------------------------

/** @param {string} userId @param {string} blockedId @returns {Promise<true>} */
export function blockUser(userId, blockedId) {
  const db = readDb()
  if (!db.blocks.some((b) => b.blockerId === userId && b.blockedId === blockedId)) {
    db.blocks.push({ id: uid('block'), blockerId: userId, blockedId, createdAt: new Date().toISOString() })
    writeDb(db)
  }
  return delay(true)
}

/** @param {string} userId @param {string} blockedId @returns {Promise<true>} */
export function unblockUser(userId, blockedId) {
  const db = readDb()
  db.blocks = db.blocks.filter((b) => !(b.blockerId === userId && b.blockedId === blockedId))
  writeDb(db)
  return delay(true)
}

/** @param {string} userId @returns {Promise<string[]>} */
export function listBlockedUserIds(userId) {
  const db = readDb()
  return delay(db.blocks.filter((b) => b.blockerId === userId).map((b) => b.blockedId))
}

/** @param {string} userId @returns {Promise<{id: string, displayName: string}[]>} */
export function listBlockedUsers(userId) {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  return delay(
    db.blocks.filter((b) => b.blockerId === userId).map((b) => ({ id: b.blockedId, displayName: names[b.blockedId] ?? 'Someone' }))
  )
}

// Mirrors schema.sql's auto_hide_reported_post trigger: once a post has 3+
// distinct reporters it's auto-hidden pending admin review (see
// dismissReportsForPost below for the un-hide-on-review half).
const AUTO_HIDE_REPORT_THRESHOLD = 3

/** @param {string} postId @param {string} reporterId @param {string} reason @returns {Promise<true>} */
export function reportPost(postId, reporterId, reason) {
  const db = readDb()
  if (!db.postReports.some((r) => r.postId === postId && r.reporterId === reporterId)) {
    db.postReports.push({ id: uid('report'), postId, reporterId, reason, createdAt: new Date().toISOString() })
    const distinctReporters = new Set(db.postReports.filter((r) => r.postId === postId).map((r) => r.reporterId))
    if (distinctReporters.size >= AUTO_HIDE_REPORT_THRESHOLD) {
      const post = db.betPosts.find((p) => p.id === postId)
      if (post) post.autoHidden = true
    }
    writeDb(db)
  }
  return delay(true)
}

// --- Report moderation ---------------------------------------------------

/**
 * @returns {Promise<{id: string, reason: string, createdAt: string, reporterName: string, postId: string, post: {id: string, userId: string, authorName: string, event: string, stake: number|null, status: string}}[]>}
 */
export function listAllReports() {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  return delay(
    db.postReports
      .map((r) => {
        const post = db.betPosts.find((p) => p.id === r.postId)
        if (!post) return null
        return {
          id: r.id,
          reason: r.reason,
          createdAt: r.createdAt,
          reporterName: names[r.reporterId] ?? 'Someone',
          postId: r.postId,
          post: {
            id: post.id,
            userId: post.userId,
            authorName: names[post.userId] ?? 'Someone',
            event: post.selections?.[0]?.event ?? 'Bet',
            stake: post.stake,
            status: post.status
          }
        }
      })
      .filter((r) => r !== null)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  )
}

/** @param {string} postId @returns {Promise<true>} */
export function dismissReportsForPost(postId) {
  const db = readDb()
  db.postReports = db.postReports.filter((r) => r.postId !== postId)
  const post = db.betPosts.find((p) => p.id === postId)
  if (post) post.autoHidden = false
  writeDb(db)
  return delay(true)
}

/** @param {string} postId @returns {Promise<true>} */
export function removePost(postId) {
  const db = readDb()
  db.betPosts = db.betPosts.filter((p) => p.id !== postId)
  db.reactions = db.reactions.filter((r) => r.betId !== postId)
  db.comments = db.comments.filter((c) => c.betId !== postId)
  db.postReports = db.postReports.filter((r) => r.postId !== postId)
  writeDb(db)
  return delay(true)
}

// --- Error logs --------------------------------------------------------

/** @param {{text: string, parsed: {bookmaker?: string|null}}} report @returns {Promise<void>} */
export function logScanReport(report) {
  const db = readDb()
  const sessionRaw = localStorage.getItem(SESSION_KEY)
  db.errorLogs.push({
    id: uid('err'),
    message: `Scan report: ${report.parsed?.bookmaker || 'unknown bookmaker'}`,
    stack: `${JSON.stringify(report.parsed ?? {})}\n---\n${String(report.text ?? '')}`.slice(0, 4000),
    route: 'scan-report',
    userId: sessionRaw ? JSON.parse(sessionRaw).id : null,
    userAgent: typeof navigator === 'undefined' ? null : navigator.userAgent,
    createdAt: new Date().toISOString()
  })
  writeDb(db)
  return delay(undefined)
}

// --- Suggestions ("Suggest a change" box) ------------------------------

/** @param {{message: string, page?: string|null}} input @returns {Promise<void>} */
export function submitSuggestion(input) {
  const message = String(input.message ?? '').trim().slice(0, 2000)
  if (message.length < 3) return Promise.reject(new Error('Write a few words about what to change.'))
  const db = readDb()
  const sessionRaw = localStorage.getItem(SESSION_KEY)
  db.suggestions.push({
    id: uid('sug'),
    userId: sessionRaw ? JSON.parse(sessionRaw).id : null,
    message,
    page: input.page ?? null,
    createdAt: new Date().toISOString()
  })
  writeDb(db)
  return delay(undefined)
}

/** @returns {Promise<{id: string, userId: string|null, displayName: string|null, message: string, page: string|null, createdAt: string}[]>} */
export function listSuggestions() {
  const db = readDb()
  return delay(
    [...db.suggestions]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 200)
      .map((x) => ({ ...x, displayName: db.users.find((u) => u.id === x.userId)?.displayName ?? null }))
  )
}

/** @param {string} id @returns {Promise<void>} */
export function deleteSuggestion(id) {
  const db = readDb()
  db.suggestions = db.suggestions.filter((x) => x.id !== id)
  writeDb(db)
  return delay(undefined)
}

/** @param {{message: string, stack?: string|null, route?: string|null}} entry @returns {Promise<void>} */
export function logClientError(entry) {
  // Same client-side throttle as the Supabase path: drop a repeat of the same
  // error inside the window so a render loop can't flood the local store either.
  if (shouldSkipErrorLog(entry)) return delay(undefined)
  const db = readDb()
  const sessionRaw = localStorage.getItem(SESSION_KEY)
  const userId = sessionRaw ? JSON.parse(sessionRaw).id : null
  db.errorLogs.push({
    id: uid('err'),
    message: entry.message.slice(0, 2000),
    stack: entry.stack ? entry.stack.slice(0, 4000) : null,
    route: entry.route ?? null,
    userId,
    userAgent: typeof navigator === 'undefined' ? null : navigator.userAgent,
    createdAt: new Date().toISOString()
  })
  writeDb(db)
  return delay(undefined)
}

/** @returns {Promise<ErrorLog[]>} */
export function listErrorLogs() {
  const db = readDb()
  return delay([...db.errorLogs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 200))
}

/** @param {string} id @returns {Promise<void>} */
export function deleteErrorLog(id) {
  const db = readDb()
  db.errorLogs = db.errorLogs.filter((e) => e.id !== id)
  writeDb(db)
  return delay(undefined)
}

// --- Admin analytics ----------------------------------------------------
// No identity/is_admin check here, unlike dataStore.js's Supabase path
// (which goes through netlify/functions/admin-analytics.js for that) -
// local mode has no real security boundary, same as listErrorLogs/
// listAllReports above.
const DAYS = 30
const TOP_N = 5

/** @returns {Promise<AdminAnalytics>} */
export function getAdminAnalytics() {
  const db = readDb()
  const names = Object.fromEntries(db.users.map((u) => [u.id, u.displayName]))
  const allBets = [...db.betPosts, ...db.manualEntries]
  const settledStatuses = ['won', 'lost', 'void']

  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const todayKey = now.toISOString().slice(0, 10)

  const overview = {
    totalUsers: db.users.length,
    totalGroups: db.groups.length,
    totalBets: allBets.length,
    totalSettled: allBets.filter((b) => settledStatuses.includes(b.status)).length,
    signupsToday: db.users.filter((u) => u.createdAt?.slice(0, 10) === todayKey).length,
    signupsThisWeek: db.users.filter((u) => new Date(u.createdAt) >= weekAgo).length
  }

  const signupsByDay = bucketByDay(db.users, 'createdAt', DAYS)
  const betsByDay = bucketByDay(allBets, 'createdAt', DAYS)
  const groupsByDay = bucketByDay(db.groups, 'createdAt', DAYS)

  const activityRows = [
    ...allBets.map((r) => ({ userId: r.userId, at: r.createdAt })),
    ...db.comments.map((r) => ({ userId: r.userId, at: r.createdAt })),
    ...db.reactions.map((r) => ({ userId: r.userId, at: r.createdAt })),
    ...db.groupMessages.map((r) => ({ userId: r.userId, at: r.createdAt })),
    ...db.directMessages.map((r) => ({ userId: r.senderId, at: r.createdAt })),
    ...db.betCopies.map((r) => ({ userId: r.copyingUserId, at: r.createdAt })),
    ...db.predictorEntries.map((r) => ({ userId: r.userId, at: r.createdAt }))
  ]
  const activeUsers = {
    dau: distinctUsersSince(activityRows, new Date(now.getTime() - 24 * 60 * 60 * 1000)),
    wau: distinctUsersSince(activityRows, weekAgo),
    mau: distinctUsersSince(activityRows, new Date(now.getTime() - DAYS * 24 * 60 * 60 * 1000))
  }

  const byUser = new Map()
  for (const row of allBets) {
    if (!byUser.has(row.userId)) byUser.set(row.userId, [])
    byUser.get(row.userId).push({ stake: row.stake, status: row.status, potentialReturn: row.potentialReturn, settledAt: row.settledAt })
  }
  const current = []
  const longest = []
  for (const [userId, entries] of byUser) {
    const name = names[userId] ?? 'Someone'
    const streak = computeStreak(entries)
    if (streak.type === 'won' && streak.count > 0) current.push({ userId, name, count: streak.count })
    const longestCount = computeLongestWinStreak(entries)
    if (longestCount > 0) longest.push({ userId, name, count: longestCount })
  }
  current.sort((a, b) => b.count - a.count)
  longest.sort((a, b) => b.count - a.count)

  return delay({
    overview,
    signupsByDay,
    betsByDay,
    groupsByDay,
    activeUsers,
    topStreaks: { current: current.slice(0, TOP_N), longest: longest.slice(0, TOP_N) },
    generatedAt: now.toISOString()
  })
}

// --- Demo mode -----------------------------------------------------------
// "Try it without an account": wipes the local db, then builds a believable
// little world - you, four mates, one group, a spread of settled bets across
// football/UFC/boxing/racing - and signs you in as "You". Everything is
// relative to now so the Week/Month leaderboard windows are populated. Safe
// to call repeatedly (it always starts from a clean db) and only ever runs on
// the localStorage backend, so it can't touch real data.
export function seedDemoWorld() {
  const now = Date.now()
  const day = 86400000
  const iso = (msAgo) => new Date(now - msAgo).toISOString()
  const base = JSON.parse(JSON.stringify(EMPTY_DB))
  const mkUser = (id, displayName, code) => ({
    id, email: `${id}@demo.betmates.app`, displayName, dob: '1990-01-01', bookmakerPrefs: [],
    notificationPrefs: { betPosted: true, betActivity: true, betSettled: true, oddsMoved: false, kickoffReminders: false },
    friendCode: code, acceptedTermsAt: iso(30 * day), createdAt: iso(30 * day), isAdmin: false, avatarUrl: null,
    stakeLimitAmount: null, stakeLimitPeriod: null, limitBuddyId: null, bankrollAmount: null, stakingRule: null,
    streakCurrentCount: 0, streakLastLoggedDate: null, streakFreezesUsed: 0, selfExclusionUntil: null,
    isPremium: false, premiumUntil: null, referredBy: null
  })
  const me = mkUser('demo-you', 'Alex', 'DEMOYO')
  const mates = [mkUser('demo-jess', 'Jess', 'DEMOJE'), mkUser('demo-danny', 'Danny', 'DEMODA'), mkUser('demo-priya', 'Priya', 'DEMOPR'), mkUser('demo-marcus', 'Marcus', 'DEMOMA')]
  base.users.push(me, ...mates)
  base.groups.push({
    id: 'demo-group', name: 'The Lads', inviteCode: 'DEMOGP', createdBy: me.id, createdAt: iso(25 * day), isDiscoverable: false,
    memberCount: 5, priceAmount: null, priceCurrency: 'gbp', stripeConnectAccountId: null, stripeConnectChargesEnabled: false
  })
  for (const u of [me, ...mates]) base.groupMembers.push({ groupId: 'demo-group', userId: u.id, joinedAt: iso(24 * day) })

  let n = 0
  // [user, sport, event, selection, odds, stake, status, days ago]
  const BETS = [
    ['demo-jess', 'football', 'Arsenal v Chelsea', 'Arsenal to win', 2.1, 20, 'won', 1],
    ['demo-jess', 'football', 'Man City v Everton', 'Man City to win', 1.5, 30, 'won', 3],
    ['demo-jess', 'ufc', 'Jones v Aspinall', 'Aspinall to win', 2.4, 10, 'lost', 4],
    ['demo-jess', 'boxing', 'Usyk v Fury', 'Usyk to win', 1.8, 25, 'won', 6],
    ['demo-danny', 'ufc', 'Pereira v Hill', 'Pereira by KO', 2.6, 15, 'won', 2],
    ['demo-danny', 'ufc', 'Topuria v Volkanovski', 'Topuria to win', 1.7, 20, 'won', 5],
    ['demo-danny', 'football', 'Spurs v Newcastle', 'Both teams to score', 1.8, 20, 'lost', 3],
    ['demo-danny', 'racing', 'Ascot 3:15', 'Golden Mile', 4.5, 10, 'lost', 7],
    ['demo-priya', 'football', 'Liverpool v United', 'Liverpool to win', 1.65, 25, 'won', 2],
    ['demo-priya', 'football', 'Villa v West Ham', 'Over 2.5 goals', 1.9, 20, 'won', 4],
    ['demo-priya', 'boxing', 'Joshua v Dubois', 'Dubois to win', 2.9, 10, 'lost', 8],
    ['demo-marcus', 'football', 'Brighton v Fulham', 'Draw', 3.4, 15, 'lost', 2],
    ['demo-marcus', 'racing', 'Cheltenham 2:40', 'Constitution Hill', 1.4, 40, 'won', 6],
    ['demo-marcus', 'ufc', 'Makhachev v Tsarukyan', 'Makhachev to win', 1.5, 30, 'lost', 9],
    [me.id, 'football', 'Leeds v Sunderland', 'Leeds to win', 2.2, 15, 'won', 1],
    [me.id, 'boxing', 'Canelo v Crawford', 'Crawford to win', 2.0, 20, 'lost', 5],
    [me.id, 'football', 'Chelsea v Spurs', 'Chelsea to win', 2.0, 10, 'open', 0]
  ]
  for (const [userId, sport, event, selection, odds, stake, status, daysAgo] of BETS) {
    const settled = status !== 'open'
    base.betPosts.push({
      id: `demo-bet-${n++}`, groupId: 'demo-group', userId, sport, marketType: 'single',
      selections: [{ event, market: 'Match result', selection, odds, bookmaker: 'Bet365' }],
      stake, stakeHidden: false, potentialReturn: status === 'won' ? Math.round(stake * odds * 100) / 100 : status === 'lost' ? 0 : Math.round(stake * odds * 100) / 100,
      status, createdAt: iso((daysAgo + 0.4) * day), settledAt: settled ? iso(daysAgo * day) : null, outcomes: null,
      // Most demo bets are public so the Home feed ("Everyone's picks") isn't empty on first look.
      visibility: n % 3 === 0 ? 'group' : 'public', caption: null, photoUrl: null, videoUrl: null, tag: null, autoHidden: false
    })
  }
  writeDb(base)
  localStorage.setItem(SESSION_KEY, JSON.stringify(me))
}

/** Wipes everything demo mode created (the local db + session). */
export function clearLocalWorld() {
  localStorage.removeItem(DB_KEY)
  localStorage.removeItem(SESSION_KEY)
}
