import { unusualBetMessage } from '../utils/unusualBet.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { analytics } from '../lib/analyticsClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import * as dataStore from '../lib/dataStore.js'
import { notifyGroup } from '../lib/notify.js'
import { announceBetsChanged } from '../lib/betEvents.js'
import { BOOKMAKERS } from '../lib/bookmakers.js'
import { SPORT_LABEL } from '../lib/sportsConfig.js'
import { parseOddsInput } from '../utils/oddsFormat.js'
import { groupLegsByEvent } from '../utils/betSlipOcr.js'
import { setBetEvent, setBetLeg, removeBetLeg, splitBetLeg, canMergeUp, mergeBetUp, separateBetsProblem } from '../utils/separateBets.js'
import { selectionChecks, foundLines, usableScanLines, scanJunkWarning } from '../utils/scanReview.js'
import { scanSlipImages } from '../lib/slipScan.js'
import { parseBetLink, importFromLink, betLinkKey } from '../lib/betLinks.js'
import { detectLossChasing } from '../utils/lossChasing.js'
import { stakingPlanWarning } from '../utils/stakingPlan.js'
import { detectBigStake } from '../utils/bigStake.js'
import { periodStart, sumStakesSince, wouldExceedLimit } from '../utils/spendLimit.js'
import { useAsyncAction } from '../lib/useAsyncAction.js'
import { useEscapeKey } from '../lib/useEscapeKey.js'
import { CameraIcon, SparkIcon, WarningIcon, EyesIcon, RulerIcon, TrendUpIcon } from './icons/Icons.jsx'
import { useDelayedClose } from '../lib/useDelayedClose.js'
import GamePicker from './GamePicker.jsx'
import { backdropDismissProps } from '../lib/sheetDismiss.js'
import { saveDraft, readDraft, clearDraft as clearSavedDraft, describeDraft } from '../lib/slipDraft.js'

const SPORT_OPTIONS = Object.entries(SPORT_LABEL).filter(([key]) => key !== 'multi')

// Freeform bet logging for anything that didn't come off the app's own Odds
// tab - a real bookmaker slip for a market this app doesn't list, an old
// paper slip, a bet placed somewhere else entirely. The optional photo scan
// (src/lib/ocr.js, client-side, no server involved) only ever prefills
// stake/odds - it can't reliably tell one bookmaker's slip layout from
// another's, so event/market/selection always stay free text for the user
// to type from what they can see in the photo or the raw recognised text
// shown below the scan control.
// "Share with: Everyone" - a public post (no group; counts on the public Ranks board and is visible to
// every signed-in user). Never a remembered default: going public is a deliberate choice, each time.
const PUBLIC = 'public'
// A bet posted to a real group has a group id; a public one has none.
const groupOf = (dest) => (dest && dest !== PUBLIC ? dest : null)

// Kickoff / feed id from a game-picker leg, only while the event text still matches what was picked.
function pickedFields(meta, eventText) {
  if (!meta || !eventText || meta.event?.trim() !== eventText.trim()) return {}
  return { ...(meta.kickoff ? { kickoff: meta.kickoff } : {}), ...(meta.eventId ? { eventId: meta.eventId } : {}) }
}

// The group's name on the final button, so it says exactly who will see the slip. Long names are trimmed to stay on one line.
function shortGroupName(name) {
  const n = (name ?? '').trim()
  if (!n) return 'group'
  return n.length > 24 ? `${n.slice(0, 23).trimEnd()}…` : n
}

export default function ManualEntrySheet({ userId, onClose, onSaved, preferredGroupId, initialImage, initialLink, startWithImport = false, resumeOnOpen = false }) {
  const { user, refreshUser } = useAuth()
  const { showToast } = useToast()
  const [sport, setSport] = useState('football')
  const [event, setEvent] = useState('')
  const [market, setMarket] = useState('')
  const [selection, setSelection] = useState('')
  // Set when the first leg came from the game picker (not typed): the fixture's kickoff + feed id ride along on the saved
  // leg so settlement and the Cup can find the game. { event, kickoff, eventId } - ignored if the event text is edited.
  const [firstMeta, setFirstMeta] = useState(null)
  // Which of Event / Market / Selection was last tapped into, so a scanned line chip knows where to go.
  const [lastBox, setLastBox] = useState(null)
  // Fields filled from the scan's own text when exactly one line looked like a game ("A v B"): outlined until touched.
  const [scanPrefill, setScanPrefill] = useState({})
  // The type-it-yourself fields stay tucked away until they're needed (nothing picked/scanned yet and the person asks).
  const [showHand, setShowHand] = useState(false)
  // The "Import a slip" panel (scan / paste / link). Closed to begin with: picking the game is the main way in.
  const [importOpen, setImportOpen] = useState(Boolean(initialImage || initialLink || startWithImport))
  // Further legs of an accumulator / multi. The first leg lives in the event/market/
  // selection fields above, as it always has; these are legs 2+. A multi's price is the
  // bet's TOTAL (what the slip prints), so there's no per-leg price to type.
  const [extraLegs, setExtraLegs] = useState([])
  const [legsNote, setLegsNote] = useState(null)
  const [foldShort, setFoldShort] = useState(null) // { read, total }: a fold whose later legs aren't on the screenshot
  const [scanAcca, setScanAcca] = useState(false) // the slip itself said "Accumulator"
  // Set when a scan found several selections and they're being logged as SEPARATE bets:
  // [{ event, legs: [{ market, selection }], odds, stake }]. null = the normal one-bet form.
  const [bets, setBets] = useState(null)
  const [scannedLegs, setScannedLegs] = useState([])
  const [oddsInput, setOddsInput] = useState('')
  const [bookmaker, setBookmaker] = useState(BOOKMAKERS[0])
  const [stake, setStake] = useState('')
  const [scanning, setScanning] = useState(false)
  const [scanPct, setScanPct] = useState(0)
  // Which screenshot of several is being read ({ index, total }), null for a single image.
  const [scanPart, setScanPart] = useState(null)
  const [rawText, setRawText] = useState('')
  const [scanEmptyGuess, setScanEmptyGuess] = useState(false)
  // What the last scan found and how sure it was (see parseSlipText's `checks`) - drives the "check what we read" card.
  const [scanReview, setScanReview] = useState(null)
  const [reportState, setReportState] = useState('idle') // idle | sending | sent | failed
  const [touched, setTouched] = useState({}) // fields the user has since edited by hand, so their outline clears
  const [saving, setSaving] = useState(false)
  // Where this bet goes. '' = just my private Tracker; otherwise a group id, so the bet shows
  // up in that group's feed and counts on its leaderboard. Without this a bet you placed at
  // a bookmaker and scanned in never reached your mates - only bets picked from our own
  // Odds tab could be posted to a group.
  const [groups, setGroups] = useState([])
  const [groupId, setGroupId] = useState('')
  const [hideStake, setHideStake] = useState(false)
  // A bookmaker free bet / credit: stake isn't your money and isn't returned (see utils/betMoney.js).
  const [freeBet, setFreeBet] = useState(false)
  // A bookmaker share link attached to this bet (see lib/betLinks.js): mates get an "Open bet link" button.
  const [betLink, setBetLink] = useState(null) // { url, bookmaker }
  const [linkInput, setLinkInput] = useState('')
  const [linkMsg, setLinkMsg] = useState(null)
  const [error, setError] = useState(null)
  const [entries, setEntries] = useState(null)
  const runAsync = useAsyncAction()
  const { closing, requestClose } = useDelayedClose(onClose)
  // Set further down (it needs the form's state); read here at the moment of closing. Esc, Cancel and a tap outside the
  // sheet all used to throw away a half-typed slip silently.
  const draftRef = useRef(false)
  function closeWithCare() {
    if (draftRef.current) {
      if (!window.confirm('Discard this slip? What you typed will be lost.')) return
      clearSavedDraft(userId)
    }
    requestClose()
  }
  useEscapeKey(closeWithCare, !saving && !scanning)

  useEffect(() => {
    Promise.all([dataStore.listBetPostsByUser(userId), dataStore.listManualEntries(userId)]).then(([posted, manual]) => {
      setEntries([...posted, ...manual])
    })
  }, [userId])

  // Offer the user's groups, defaulting to the one they posted to last (or their only group).
  useEffect(() => {
    let cancelled = false
    dataStore
      .listMyGroups(userId)
      .then((list) => {
        if (cancelled) return
        setGroups(list)
        // Private unless the sheet was opened from inside a group (then that group). Nothing else preselects one - not the
        // user's last choice, not "their only group": the + on Home used to open on "Post to group" for anyone in a single
        // group, and the Share with box is far enough down a phone screen to miss. A bet shared by accident is shown to mates,
        // notified, and (after kick-off) can't be taken back.
        let pick = ''
        if (preferredGroupId !== undefined) pick = list.some((g) => g.id === preferredGroupId) ? preferredGroupId : ''
        if (draftGroupRef.current && list.some((g) => g.id === draftGroupRef.current)) pick = draftGroupRef.current
        setGroupId(pick)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- preferredGroupId is only read when the sheet opens (it's fixed for the life of the sheet)
  }, [userId])

  const destName = (dest) => (dest === PUBLIC ? 'the public leaderboard' : (groups.find((g) => g.id === dest)?.name ?? 'your group'))

  // Saves one bet: into the chosen group (feed + leaderboard) or, with no group, the private
  // Tracker exactly as before. Returns the group id it landed in, if any.
  async function saveEntry({ sport, marketType, selections, stake, potentialReturn }, { notify = true } = {}) {
    if (!groupId) {
      await dataStore.addManualEntry({ userId, sport, marketType, selections, stake, potentialReturn })
      return null
    }
    if (groupId === PUBLIC) {
      await dataStore.createBetPost({
        groupId: null,
        userId,
        sport,
        marketType,
        selections,
        stake,
        stakeHidden: hideStake && stake != null,
        potentialReturn,
        visibility: 'public',
        caption: null,
        photoUrl: null,
        videoUrl: null,
        tag: null
      })
      return PUBLIC
    }
    await dataStore.createBetPost({
      groupId,
      userId,
      sport,
      marketType,
      selections,
      stake,
      stakeHidden: hideStake && stake != null,
      potentialReturn,
      visibility: 'group',
      caption: null,
      photoUrl: null,
      videoUrl: null,
      tag: null
    })
    if (!notify) return groupId
    const groupName = groups.find((g) => g.id === groupId)?.name ?? 'your group'
    const first = selections[0]
    notifyGroup(
      groupId,
      {
        title: `${user.displayName} posted a bet in ${groupName}`,
        body: `${first.event} - ${first.market}: ${first.selection}${selections.length > 1 ? ` +${selections.length - 1} more` : ''}`,
        url: `/groups/${groupId}`
      },
      userId,
      'betPosted'
    )
    return groupId
  }

  const odds = parseOddsInput(oddsInput)
  // Only after a scan: typed-in bets can be anything the person meant. A scan that filled "Football" or
  // "© BET BUILDER" is OCR furniture, and saving it silently is how junk slips landed on the board.
  const junkWarning = scanJunkWarning({
    scanned: Boolean(scanReview),
    sport,
    event,
    market,
    selection,
    extraLegs,
    bets
  })
  // The typed event/market/selection fields: shown once something is in them (picked, scanned or typed) or on request.
  // A first leg that came from the picker and hasn't been edited since is shown as a card under the picker, not as three
  // typed boxes (which made a picked bet look like something you had to type).
  const pickedFirst = Boolean(firstMeta) && firstMeta.event?.trim() === event.trim() && firstMeta.market === market && firstMeta.selection === selection
  const showFirstFields = showHand || scannedLegs.length > 0 || (Boolean(event || market || selection) && !pickedFirst)
  const typedExtras = extraLegs.some((l) => !l.picked)
  // The typed first-leg boxes are showing (hand entry, or a scan that filled them): the picker steps aside. A scan split into
  // separate bets keeps the picker, as before.
  const handMode = showFirstFields && !bets
  // Typed in or scanned (no picked game behind it), so its result is marked by hand.
  const handMarkedBet = Boolean(handMode || bets || typedExtras)
  // Is there anything in the form a scan would wipe? (see scanImage)
  draftRef.current = Boolean(event || market || selection || extraLegs.length || bets?.length || oddsInput || stake)

  // An unfinished slip from earlier (a refresh, a dropped tab) is offered back, never restored silently. Not offered when the
  // sheet was opened to scan an image or link that was just shared in.
  const [resumeOffer, setResumeOffer] = useState(() => (initialImage || initialLink ? null : readDraft(userId)))
  // The group the resumed draft was going to; applied once the group list has loaded (it loads after the sheet opens).
  const draftGroupRef = useRef(null)
  // Keep what's in the form while it's being typed. Not while a Resume offer is showing over an empty form (that would
  // overwrite the draft before the person chose), and not for a multi-bet scan (it is rebuilt by scanning again).
  useEffect(() => {
    if (bets) return
    const form = { sport, event, market, selection, firstMeta, extraLegs, oddsInput, bookmaker, stake, groupId, hideStake, freeBet, betLink }
    const t = setTimeout(() => saveDraft(userId, form), 400)
    return () => clearTimeout(t)
  }, [userId, bets, sport, event, market, selection, firstMeta, extraLegs, oddsInput, bookmaker, stake, groupId, hideStake, freeBet, betLink])
  // The browser's Back button closes this form first, instead of navigating the page underneath it (which left the form
  // open over a different page). The form pushes one history entry while it is open; Back pops it. The draft is saved on the
  // way out, so the slip can be resumed. A normal close takes its own entry back off again.
  const formRef = useRef(null)
  formRef.current = bets ? null : { sport, event, market, selection, firstMeta, extraLegs, oddsInput, bookmaker, stake, groupId, hideStake, freeBet, betLink }
  const requestCloseRef = useRef(requestClose)
  requestCloseRef.current = requestClose
  useEffect(() => {
    window.history.pushState({ ...(window.history.state ?? {}), slipSheet: true }, '')
    let closedByBack = false
    const onPop = () => {
      if (window.history.state?.slipSheet) return // moving forward onto our own entry: nothing to do
      closedByBack = true
      if (formRef.current) saveDraft(userId, formRef.current)
      requestCloseRef.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      // Closed some other way (Cancel, save): take our entry off again, if it is still the current one.
      if (!closedByBack && window.history.state?.slipSheet) window.history.back()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, while the form is open
  }, [])
  // Typing something new takes over from the offer.
  useEffect(() => {
    if (resumeOffer && draftRef.current) setResumeOffer(null)
  }, [resumeOffer, event, market, selection, oddsInput, stake, extraLegs.length])
  function resumeDraft() {
    const d = resumeOffer
    if (!d) return
    setSport(d.sport ?? 'football')
    setEvent(d.event ?? '')
    setMarket(d.market ?? '')
    setSelection(d.selection ?? '')
    setFirstMeta(d.firstMeta ?? null)
    setExtraLegs(Array.isArray(d.extraLegs) ? d.extraLegs : [])
    setOddsInput(d.oddsInput ?? '')
    if (d.bookmaker) setBookmaker(d.bookmaker)
    setStake(d.stake ?? '')
    setHideStake(Boolean(d.hideStake))
    setFreeBet(Boolean(d.freeBet))
    setBetLink(d.betLink ?? null)
    // Only a group they still belong to (the list may still be loading, in which case the sheet's own choice stands).
    draftGroupRef.current = d.groupId || null
    if (!d.groupId || groups.some((g) => g.id === d.groupId)) setGroupId(d.groupId ?? '')
    setShowHand(!d.firstMeta || Boolean(d.event || d.market || d.selection))
    setResumeOffer(null)
  }
  // Opened from "Scan a slip screenshot": the scan panel sits below the game list, so bring it into view (the sheet used to open
  // at the top with the game picker and nothing saying where the scanning was).
  useEffect(() => {
    if (!startWithImport) return
    const t = setTimeout(() => document.getElementById('import-slip-panel')?.scrollIntoView({ block: 'start' }), 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, [])
  // From Home's "Resume your unfinished slip": put it back without asking again.
  useEffect(() => {
    if (resumeOnOpen && resumeOffer) resumeDraft()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, [])
  const scanLines = rawText ? usableScanLines(rawText) : []
  // Where a tapped scan line goes: the box chosen in the Game / Market / Pick switch (or the one last typed into), else the
  // first empty one. Shown on screen so it is never a surprise.
  const chipTarget = lastBox ?? ['event', 'market', 'selection'].find((k) => !({ event, market, selection })[k].trim()) ?? 'event'
  function putScanLine(line) {
    const boxes = { event: [event, setEvent], market: [market, setMarket], selection: [selection, setSelection] }
    const name = chipTarget
    boxes[name][1](line.slice(0, name === 'market' ? 80 : 120))
    setTouched((t) => ({ ...t, [name]: true }))
    if (name === 'event') setScanPrefill({})
    // Move on to the next empty box, so tapping three lines in order fills all three.
    const order = ['event', 'market', 'selection']
    setLastBox(order.slice(order.indexOf(name) + 1).find((k) => !boxes[k][0].trim()) ?? null)
  }
  function dropDraft() {
    clearSavedDraft(userId)
    setResumeOffer(null)
  }
  const summaryLegs = [...(pickedFirst ? [{ event, market, selection }] : []), ...extraLegs.filter((l) => l.picked)]
  const stakeNum = stake ? Number(stake) : null
  // What this bet takes out of the user's own pocket - a free bet takes nothing, so it must not trip
  // the spend limit or the "big stake" nudges.
  const spendNum = freeBet ? 0 : stakeNum
  const freeFlag = { ...(freeBet ? { freeBet: true } : {}), ...(betLink ? { betLink: betLink.url } : {}) }
  const potentialReturn = stakeNum && odds ? Math.round(stakeNum * odds * 100) / 100 : null
  const periodSpend = useMemo(() => {
    if (!entries || !user.stakeLimitAmount) return null
    return sumStakesSince(entries, periodStart(user.stakeLimitPeriod))
  }, [entries, user.stakeLimitAmount, user.stakeLimitPeriod])
  const sanityCheckOn = user.notificationPrefs?.preBetSanityCheck ?? false
  const lossChasing = sanityCheckOn ? detectLossChasing(entries, spendNum) : null
  const stakingWarning = sanityCheckOn ? stakingPlanWarning(user, spendNum) : null
  const bigStake = sanityCheckOn ? detectBigStake(entries, spendNum) : null

  // One or several screenshots of the same slip (a long accumulator scrolls, so people send it in two or
  // three overlapping pieces). Each is read in turn and the text joined; the parser drops repeated legs.
  // "Paste a bet link": attach it, never fetch it. Anything the link itself spells out is filled in; if
  // nothing is readable (the usual case until a bookmaker's format is known) the form stays for manual
  // entry with the link kept. Nothing is saved until the user taps Save.
  function handleBetLink(text) {
    const parsed = parseBetLink(text)
    if (!parsed.ok) {
      setLinkMsg(
        parsed.reason === 'empty'
          ? null
          : parsed.reason === 'no-link'
            ? "That doesn't have a link in it."
            : "Couldn't read this link - it isn't from a supported bookmaker. Fill the bet in below instead."
      )
      return
    }
    const key = betLinkKey(parsed.url)
    if ((entries ?? []).some((e) => e.selections?.[0]?.betLink && betLinkKey(e.selections[0].betLink) === key)) {
      setLinkMsg("You've already logged that link.")
      return
    }
    setImportOpen(true)
    setBetLink({ url: parsed.url, bookmaker: parsed.bookmaker })
    setLinkInput('')
    const read = importFromLink(parsed)
    if (read?.event) setEvent((cur) => cur || read.event)
    if (read?.odds) setOddsInput((cur) => cur || String(read.odds))
    if (read?.stake) setStake((cur) => cur || String(read.stake))
    if (BOOKMAKERS.includes(parsed.bookmaker)) setBookmaker(parsed.bookmaker)
    setLinkMsg(
      read
        ? 'Link attached. Check what we read from it below.'
        : "Link attached. We can't read the bet from it, so fill the details in below - your mates get an Open bet link button."
    )
  }

  // The phone's Share sheet (Bet365's Share button, a screenshot's Share, anything) has a "Copy" action.
  // A web app can't appear in the iPhone share sheet, but it can read what was copied - on a tap, which
  // is what makes iOS show its own "Paste" confirmation. An image goes to the slip scanner; a link goes
  // to the bet-link box.
  async function pasteFromClipboard() {
    if (!navigator.clipboard?.read) {
      showToast("This browser can't paste images - use Choose a photo")
      return
    }
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'))
        if (imageType) {
          const blob = await item.getType(imageType)
          await scanImage([new File([blob], 'pasted-slip', { type: imageType })])
          return
        }
      }
      for (const item of items) {
        if (item.types.includes('text/plain')) {
          const text = await (await item.getType('text/plain')).text()
          if (text.trim()) {
            handleBetLink(text)
            return
          }
        }
      }
      showToast('Nothing to paste - copy the bet image from the Share menu first')
    } catch {
      // Permission refused / dismissed the Paste prompt - not an error worth a scary message.
      showToast("Couldn't paste - copy the bet image from the Share menu, then tap again")
    }
  }

  // A field the scan wasn't sure of (or couldn't read) is outlined until the user touches it.
  const needsLook = (field) => scanReview?.checks?.some((c) => c.field === field && c.level !== 'ok') && !touched[field]

  // Every scan starts a clean draft. It used to fill only the boxes that were still empty while overwriting the odds and
  // stake, so a second slip could keep the first one's selection under the new price - and leave the old separate-bet
  // cards behind. The bookmaker/sport/destination choices and any attached link are not part of the draft.
  function clearDraft() {
    setEvent('')
    setMarket('')
    setSelection('')
    setFirstMeta(null)
    setShowHand(false)
    setExtraLegs([])
    setLegsNote(null)
    setFoldShort(null)
    setScanAcca(false)
    setBets(null)
    setScannedLegs([])
    setOddsInput('')
    setStake('')
    setError(null)
    setScanEmptyGuess(false)
  }

  // "Enter by hand" is a switch: while the typed boxes are showing the picker is hidden (two Event sections at once read as
  // a mistake), and this puts the picker back, clearing the first leg that was typed or scanned into those boxes.
  function backToPicker() {
    if ((event || market || selection) && !window.confirm('Clear what is typed here and pick the game from the list instead?')) return
    setEvent('')
    setMarket('')
    setSelection('')
    setFirstMeta(null)
    setShowHand(false)
    setScannedLegs([])
    setLegsNote(null)
    setFoldShort(null)
  }

  async function scanImage(fileOrFiles) {
    const files = (Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles]).filter(Boolean)
    // A ref, not render-time state: the paste-to-scan listener below holds an older scanImage.
    if (draftRef.current && !window.confirm('Scanning starts a new bet and replaces what is in the form now. Carry on?')) return
    clearDraft()
    setImportOpen(true)
    setScanning(true)
    setScanPct(0)
    setScanPart({ index: 1, total: files.length, retry: false })
    setScanReview(null)
    setReportState('idle')
    setTouched({})
    const ok = await runAsync(async () => {
      const { text, guess, retried } = await scanSlipImages(files, {
        onProgress: setScanPct,
        onPart: (index, total, retry) => setScanPart({ index, total, retry })
      })
      setRawText(text)
      setScanReview({ checks: [...guess.checks, ...selectionChecks(guess)], found: foundLines(guess), moneyConfirmed: guess.moneyConfirmed, odds: guess.odds, stake: guess.stake, retried, parsed: { odds: guess.odds, stake: guess.stake, bookmaker: guess.bookmaker, sport: guess.sport, legs: guess.legs?.length ?? 0, foldCount: guess.foldCount } })
      if (guess.odds) setOddsInput(String(guess.odds))
      if (guess.stake) setStake(String(guess.stake))
      // Only fill what's still empty - never overwrite something the user already typed.
      if (guess.sport && SPORT_OPTIONS.some(([key]) => key === guess.sport)) setSport(guess.sport)
      if (guess.bookmaker && BOOKMAKERS.includes(guess.bookmaker)) setBookmaker(guess.bookmaker)
      if (guess.event) setEvent((cur) => cur || guess.event.slice(0, 120))
      if (guess.market) setMarket((cur) => cur || guess.market.slice(0, 80))
      if (guess.selection) setSelection((cur) => cur || guess.selection.slice(0, 120))
      // A bookmaker's "My Bets" list: several selections at once. First one goes in the
      // main fields, the rest become extra legs - and we say so, because a list can just
      // as easily be several separate bets as one accumulator, and only the user knows.
      if (guess.legs?.length > 1) {
        const [first, ...rest] = guess.legs
        setEvent(first.event.slice(0, 120))
        setMarket(first.market.slice(0, 80))
        setSelection(first.selection.slice(0, 120))
        setExtraLegs(rest.map((l) => ({ event: l.event.slice(0, 120), market: l.market.slice(0, 80), selection: l.selection.slice(0, 120) })))
        setLegsNote(guess.legs.length)
        // A bookmaker's My Bets list is one card per bet, so separate bets is the usual case;
        // the user can flip to "one accumulator" with a tap if that's what it is.
        setScannedLegs(guess.legs)
        // The slip says "Accumulator": one bet across several events, so keep the single-bet form
        // (total price + stake) instead of splitting it into separate bets. A negative note flags that
        // the legs don't add up to the slip's total price, i.e. one is probably off-screen.
        setScanAcca(Boolean(guess.accumulator))
        if (guess.accumulator) {
          setLegsNote(guess.legsMismatch ? -guess.legs.length : guess.legs.length)
        } else {
          // One event = one bet (a bet builder): the slip's own price and stake belong to it.
          const grouped = groupLegsByEvent(guess.legs)
          setBets(grouped.map((b) => ({ ...b, odds: grouped.length === 1 && guess.odds ? String(guess.odds) : '', stake: grouped.length === 1 && guess.stake ? String(guess.stake) : '' })))
        }
      }
      // A racing slip's small, busy print reads far worse than a clean
      // football fixture line, so an empty guess here is common, not rare -
      // without this, the button just reverts to its idle "Choose a photo"
      // label and nothing else visibly changes, which reads as the tap
      // having done nothing at all rather than "scanned it, found nothing".
      const readLegs = guess.legs?.length || (guess.selection ? 1 : 0)
      setFoldShort(guess.foldCount > 1 && readLegs < guess.foldCount ? { read: readLegs, total: guess.foldCount } : null)
      setScanEmptyGuess(!guess.odds && !guess.stake && !guess.selection && !guess.legs?.length)
      showToast(
        guess.odds || guess.stake || guess.selection || guess.legs?.length
          ? "Scanned it - check the details below"
          : "Scanned it, but couldn't find a clear price - see the text below and fill it in yourself"
      )
    }, "Couldn't read that photo - fill the details in below instead")
    if (!ok) setScanEmptyGuess(false)
    setScanning(false)
    setScanPart(null)
  }

  async function handleScan(e) {
    const files = [...(e.target.files ?? [])]
    e.target.value = '' // lets picking the same file again re-fire onChange
    if (!files.length) return
    await scanImage(files)
  }

  // Lets a bookmaker-app screenshot go straight in with Ctrl+V/Cmd+V rather
  // than needing to be saved to a file first - a document-level listener
  // (same shape as useEscapeKey.js) rather than an onPaste prop, since paste
  // won't reliably bubble through one element if nothing in the sheet has
  // focus yet. Ignores anything without an image item, so pasting text into
  // Event/Market/Selection is unaffected.
  useEffect(() => {
    function handlePaste(e) {
      if (scanning) return
      const items = e.clipboardData?.items
      if (!items) return
      const imageItem = [...items].find((item) => item.type.startsWith('image/'))
      if (!imageItem) return
      e.preventDefault()
      scanImage(imageItem.getAsFile())
    }
    document.addEventListener('paste', handlePaste)
    return () => document.removeEventListener('paste', handlePaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the paste-to-scan listener only needs rebinding when scanning toggles; scanImage is a component-scoped helper recreated each render
  }, [scanning])

  // An image handed in from the phone's share sheet (see lib/sharedSlip.js) is scanned on open.
  useEffect(() => {
    if (initialImage) scanImage(initialImage)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once for the image the sheet was opened with
  }, [initialImage])

  // A bookmaker share link handed in from the phone's share sheet. Waits for the user's existing bets to load
  // so a link they've already logged is caught as a duplicate, and runs once.
  const linkHandled = useRef(false)
  useEffect(() => {
    if (!initialLink || linkHandled.current || entries === null) return
    linkHandled.current = true
    handleBetLink(initialLink)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleBetLink is recreated each render; this runs once when the entries arrive
  }, [initialLink, entries])

  function updateBet(i, field, value) {
    setBets((list) => list.map((b, idx) => (idx === i ? { ...b, [field]: value } : b)))
  }

  async function handleSaveSeparate(e) {
    e.preventDefault()
    if (!bets.length) {
      setError('Nothing to save - go back and add a bet.')
      return
    }
    const problem = separateBetsProblem(bets)
    if (problem) {
      setError(problem)
      return
    }
    if (junkWarning) {
      setError(junkWarning)
      return
    }
    const parsed = bets.map((b) => ({ ...b, event: b.event.trim(), legs: b.legs.map((l) => ({ market: l.market.trim(), selection: l.selection.trim() })), price: parseOddsInput(b.odds), stakeN: b.stake ? Number(b.stake) : null }))
    const missing = parsed.findIndex((b) => !b.price)
    if (missing !== -1) {
      setError(`Enter a valid price for "${parsed[missing].event}", e.g. 2.50 or 5/2.`)
      return
    }
    const totalStake = parsed.reduce((sum, b) => sum + (b.stakeN || 0), 0)
    if (user.notificationPrefs?.stakeLimitHard && wouldExceedLimit({ periodSpend, stake: freeBet ? 0 : totalStake, amount: user.stakeLimitAmount })) {
      setError(`These would take you over your £${Number(user.stakeLimitAmount).toFixed(2)} limit, which you've set as a hard limit.`)
      return
    }
    const oddPick = parsed.map((b) => unusualBetMessage({ stake: freeBet ? null : b.stakeN, odds: b.price })).find(Boolean)
    if (oddPick && !window.confirm(oddPick)) return
    setSaving(true)
    setError(null)
    try {
      let postedTo = null
      let savedCount = 0
      try {
        for (const b of parsed) {
          const multi = b.legs.length > 1
          postedTo = await saveEntry(
            {
              sport,
              marketType: multi ? 'Bet builder' : b.legs[0].market,
              // Same convention as the accumulator: a multi-selection bet keeps its TOTAL price on
              // the first leg and 1.00 on the rest, flagged totalOnly.
              selections: b.legs.map((l, i) => ({
                event: b.event,
                market: l.market,
                selection: l.selection,
                odds: i === 0 ? b.price : 1,
                bookmaker,
                ...(multi ? { totalOnly: true } : {}),
                // A link is one bet's: it isn't attached when a scan was split into several separate bets.
                ...(i === 0 ? { ...(freeBet ? { freeBet: true } : {}), ...(betLink && parsed.length === 1 ? { betLink: betLink.url } : {}) } : {})
              })),
              stake: b.stakeN,
              potentialReturn: b.stakeN ? Math.round(b.stakeN * b.price * 100) / 100 : null
            },
            { notify: false } // one summary push below, not one per bet
          )
          savedCount += 1
        }
      } catch (err) {
        // Drop the bets that did save, so tapping Save again doesn't post them a second time - and
        // tell the group about those, since they ARE posted.
        if (savedCount) {
          setBets((list) => list.slice(savedCount))
          announceBetsChanged()
          if (groupOf(postedTo)) {
            const groupName = groups.find((g) => g.id === postedTo)?.name ?? 'your group'
            notifyGroup(
              postedTo,
              {
                title: `${user.displayName} posted ${savedCount === 1 ? 'a bet' : `${savedCount} bets`} in ${groupName}`,
                body: parsed.slice(0, savedCount).map((b) => b.event).slice(0, 3).join(', '),
                url: `/groups/${postedTo}`
              },
              userId,
              'betPosted'
            )
          }
        }
        throw err
      }
      if (groupOf(postedTo)) {
        const groupName = groups.find((g) => g.id === postedTo)?.name ?? 'your group'
        notifyGroup(
          postedTo,
          {
            title: `${user.displayName} posted ${parsed.length === 1 ? 'a bet' : `${parsed.length} bets`} in ${groupName}`,
            body: parsed.map((b) => b.event).slice(0, 3).join(', ') + (parsed.length > 3 ? ` +${parsed.length - 3} more` : ''),
            url: `/groups/${postedTo}`
          },
          userId,
          'betPosted'
        )
      }
      analytics.capture('bet_logged', { sport, bookmaker, legs: 1, count: parsed.length })
      refreshUser()
      showToast(postedTo ? `Posted ${parsed.length} bets to ${destName(postedTo)}` : `Saved ${parsed.length} bets to Tracker`)
      announceBetsChanged()
      clearSavedDraft(userId)
      onSaved?.({ groupId: groupOf(postedTo), isPublic: postedTo === PUBLIC, replaceEntry: window.history.state?.slipSheet === true })
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function updateLeg(i, field, value) {
    setExtraLegs((legs) => legs.map((l, idx) => (idx === i ? { ...l, [field]: value } : l)))
  }

  // A finished pick from the game picker fills the form: the first pick becomes the bet's first leg, later ones are
  // added as extra legs (an accumulator) with the total price multiplied up. The price is the best one we have - the
  // person changes it to what their bookmaker actually gave them.
  function fillFromPick(leg) {
    if (SPORT_OPTIONS.some(([key]) => key === leg.sport)) setSport(leg.sport)
    if (leg.bookmaker && BOOKMAKERS.includes(leg.bookmaker)) setBookmaker(leg.bookmaker)
    const meta = { event: leg.event, kickoff: leg.kickoff ?? null, eventId: leg.eventId ?? null, market: leg.market, selection: leg.selection, price: leg.odds }
    if (!event && !market && !selection) {
      setEvent(leg.event)
      setMarket(leg.market)
      setSelection(leg.selection)
      setFirstMeta(meta)
      setOddsInput(String(leg.odds))
    } else {
      setExtraLegs((legs) => [...legs, { event: leg.event, market: leg.market, selection: leg.selection, kickoff: meta.kickoff, eventId: meta.eventId, picked: true, price: leg.odds }])
      const prev = parseOddsInput(oddsInput)
      setOddsInput(String(Math.round((prev || 1) * leg.odds * 100) / 100))
    }
    setError(null)
  }

  // Total price from the picks' own prices, when every leg has one (a typed leg has none, so then the field is left to the person).
  function repriceFrom(firstPrice, extras) {
    const prices = [firstPrice, ...extras.map((l) => l.price)]
    if (prices.every((x) => Number.isFinite(x) && x > 1)) setOddsInput(String(Math.round(prices.reduce((a, b) => a * b, 1) * 100) / 100))
  }

  // i indexes summaryLegs: the picked first leg (when shown) then the picked extras, in order.
  function removePicked(i) {
    if (pickedFirst && i === 0) {
      const next = extraLegs.findIndex((l) => l.picked)
      if (next === -1) {
        setEvent('')
        setMarket('')
        setSelection('')
        setFirstMeta(null)
        setOddsInput('')
        return
      }
      const nx = extraLegs[next]
      const rest = extraLegs.filter((_, k) => k !== next)
      setEvent(nx.event)
      setMarket(nx.market)
      setSelection(nx.selection)
      setFirstMeta({ event: nx.event, kickoff: nx.kickoff, eventId: nx.eventId, market: nx.market, selection: nx.selection, price: nx.price })
      setExtraLegs(rest)
      repriceFrom(nx.price, rest)
      return
    }
    const pickedIdx = extraLegs.map((l, k) => (l.picked ? k : -1)).filter((k) => k >= 0)
    const target = pickedIdx[pickedFirst ? i - 1 : i]
    const rest = extraLegs.filter((_, k) => k !== target)
    setExtraLegs(rest)
    if (pickedFirst) repriceFrom(firstMeta.price, rest)
  }

  async function handleSave(e) {
    e.preventDefault()
    // A leg left completely blank is just ignored; a half-filled one is an error.
    const filledExtras = extraLegs.filter((l) => l.event.trim() || l.market.trim() || l.selection.trim())
    if (!event.trim() || !market.trim() || !selection.trim() || filledExtras.some((l) => !l.event.trim() || !l.market.trim() || !l.selection.trim())) {
      setError(filledExtras.length ? 'Fill in the event, market and selection for every leg.' : 'Fill in the event, market and selection.')
      return
    }
    if (junkWarning) {
      setError(junkWarning)
      return
    }
    if (!odds) {
      setError('Enter a valid price, e.g. 2.50 or 5/2.')
      return
    }
    // Hard spend limit (opt-in): actually block the log once the period's over
    // the cap, rather than only warning. The soft warning above still shows for
    // everyone; this is the binding version.
    if (user.notificationPrefs?.stakeLimitHard && wouldExceedLimit({ periodSpend, stake: spendNum, amount: user.stakeLimitAmount })) {
      setError(
        `This would take you over your £${Number(user.stakeLimitAmount).toFixed(2)} ${user.stakeLimitPeriod === 'monthly' ? 'monthly' : 'weekly'} limit. You've set that as a hard limit, so it's blocked until the ${user.stakeLimitPeriod === 'monthly' ? 'month' : 'week'} resets.`
      )
      return
    }
    const oddOne = unusualBetMessage({ stake: freeBet ? null : stakeNum, odds })
    if (oddOne && !window.confirm(oddOne)) return
    setSaving(true)
    setError(null)
    try {
      const postedTo = await saveEntry({
        sport,
        marketType: filledExtras.length ? 'Accumulator' : market.trim(),
        // One leg: unchanged. A multi stores the TOTAL price on the first leg and 1.00 on the
        // rest (the Tracker multiplies leg prices for "combined odds", so the total comes out
        // right), flagged totalOnly so it doesn't print a made-up per-leg price.
        selections: filledExtras.length
          ? [
              { event: event.trim(), market: market.trim(), selection: selection.trim(), odds, bookmaker, totalOnly: true, ...pickedFields(firstMeta, event), ...freeFlag },
              ...filledExtras.map((l) => ({ event: l.event.trim(), market: l.market.trim(), selection: l.selection.trim(), odds: 1, bookmaker, totalOnly: true, ...pickedFields(l, l.event) }))
            ]
          : [{ event: event.trim(), market: market.trim(), selection: selection.trim(), odds, bookmaker, ...pickedFields(firstMeta, event), ...freeFlag }],
        stake: stakeNum,
        potentialReturn
      })
      analytics.capture('bet_logged', { sport, bookmaker, legs: 1 + filledExtras.length })
      refreshUser()
      showToast(postedTo ? `Posted to ${destName(postedTo)}` : 'Saved to Tracker')
      announceBetsChanged()
      clearSavedDraft(userId)
      onSaved?.({ groupId: groupOf(postedTo), isPublic: postedTo === PUBLIC, replaceEntry: window.history.state?.slipSheet === true })
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`sheet-backdrop${closing ? ' closing' : ''}`} {...backdropDismissProps(closeWithCare)}>
      <div className={`sheet${closing ? ' closing' : ''}`}>
        <div className="sheet-handle" />
        <h2 className="sheet-title">Log a bet</h2>

        {resumeOffer && (
          <div className="draft-offer" role="status">
            <span>You have an unfinished slip ({describeDraft(resumeOffer)}).</span>
            <span className="draft-offer-actions">
              <button type="button" className="btn btn-primary btn-small" onClick={resumeDraft}>
                Resume
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={dropDraft}>
                Start fresh
              </button>
            </span>
          </div>
        )}

        {/* How the game gets in: picked from the list, or typed. A switch rather than a small link, and it sits above the
            Sport box so Sport stays on screen in both modes. */}
        <div className="mode-switcher log-mode-switch" role="group" aria-label="How to enter the game">
          <button type="button" className={!handMode ? 'mode-tab active' : 'mode-tab'} aria-pressed={!handMode} onClick={() => handMode && backToPicker()}>
            Pick the game
          </button>
          <button type="button" className={handMode ? 'mode-tab active' : 'mode-tab'} aria-pressed={handMode} onClick={() => setShowHand(true)}>
            Enter by hand
          </button>
        </div>
        {!handMode && (
          <GamePicker
            title="Pick the game, then your selection"
            emptyHint="Nothing listed for that sport right now - use Enter by hand."
            onPick={fillFromPick}
            sport={sport}
            onSportChange={setSport}
          />
        )}
        {summaryLegs.length > 0 && (
          <div className="picked-legs">
            <p className="picked-legs-title">{summaryLegs.length > 1 ? `Your bet - ${summaryLegs.length} selections` : 'Your bet'}</p>
            {summaryLegs.map((l, i) => (
              <div key={`${l.event}|${l.market}|${l.selection}|${i}`} className="picked-leg">
                <div className="picked-leg-text">
                  <strong>{l.selection}</strong>
                  <span>
                    {l.market} · {l.event}
                  </span>
                </div>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => removePicked(i)} aria-label={`Remove ${l.selection}`}>
                  ✕
                </button>
              </div>
            ))}
            <p className="hint">Add another market above to build it up (same game or a different one), then check the total odds and your stake below.</p>
          </div>
        )}
        {!bets && (showFirstFields || typedExtras) && (
          <div className="hand-legs">
            {showFirstFields && (
              <>
                <div className="hand-legs-head">
                  <strong>{scanReview && !showHand ? 'What we read - check it' : 'Enter the bet by hand'}</strong>
                </div>
                <label className="field">
                  <span>Sport</span>
                  <select value={sport} onChange={(e) => setSport(e.target.value)}>
                    {SPORT_OPTIONS.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          {showFirstFields && (
            <>
              {scanLines.length > 0 && (
                <div className="scan-lines">
                  <p className="hint">From your slip. Choose the box, then tap a line to put in it:</p>
                  <div className="mode-switcher scan-target" role="group" aria-label="Which box a tapped line goes in">
                    {[['event', 'Game'], ['market', 'Market'], ['selection', 'Pick']].map(([key, label]) => (
                      <button key={key} type="button" className={chipTarget === key ? 'mode-tab active' : 'mode-tab'} aria-pressed={chipTarget === key} onClick={() => setLastBox(key)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="scan-lines-chips">
                    {scanLines.map((line) => (
                      <button key={line} type="button" className="scan-line-chip" onClick={() => putScanLine(line)}>
                        {line}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <label className={`field${scanPrefill.event && !touched.event ? ' field--check' : ''}`}>
                <span>Event</span>
                <input value={event} onChange={(e) => { setEvent(e.target.value); setTouched((t) => ({ ...t, event: true })) }} onFocus={() => setLastBox('event')} placeholder="Type the game" maxLength={120} />
                {scanPrefill.event && !touched.event && <span className="hint">Taken from your slip - check it.</span>}
              </label>
              <label className="field">
                <span>Market</span>
                <input value={market} onChange={(e) => setMarket(e.target.value)} onFocus={() => setLastBox('market')} placeholder="Type the market" maxLength={80} />
              </label>
              <label className="field">
                <span>Selection</span>
                <input value={selection} onChange={(e) => setSelection(e.target.value)} onFocus={() => setLastBox('selection')} placeholder="Type your selection" maxLength={120} />
              </label>
            </>
          )}
          {extraLegs.map((leg, i) => leg.picked ? null : (
            <fieldset key={i} className="extra-leg">
              <legend>Leg {i + 2}</legend>
              <button
                type="button"
                className="btn btn-ghost btn-small extra-leg-remove"
                onClick={() => setExtraLegs((legs) => legs.filter((_, idx) => idx !== i))}
                aria-label={`Remove leg ${i + 2}`}
              >
                Remove
              </button>
              <label className="field">
                <span>Event</span>
                <input value={leg.event} onChange={(e) => updateLeg(i, 'event', e.target.value)} placeholder="Type the game" maxLength={120} />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Market</span>
                  <input value={leg.market} onChange={(e) => updateLeg(i, 'market', e.target.value)} placeholder="Type the market" maxLength={80} />
                </label>
                <label className="field">
                  <span>Selection</span>
                  <input value={leg.selection} onChange={(e) => updateLeg(i, 'selection', e.target.value)} placeholder="Type your selection" maxLength={120} />
                </label>
              </div>
            </fieldset>
          ))}
          {(showFirstFields || typedExtras) && (
            <button type="button" className="btn btn-ghost btn-small add-leg" onClick={() => setExtraLegs((legs) => [...legs, { event: '', market: '', selection: '' }])}>
              + Add another leg by hand (accumulator)
            </button>
          )}
          </div>
        )}
        {/* One quiet option for everything that reads a slip instead of picking the game: a screenshot, a paste, or a link. */}
        <button type="button" className="import-slip-toggle" aria-expanded={importOpen} aria-controls="import-slip-panel" onClick={() => setImportOpen((o) => !o)}>
          <CameraIcon /> Import a slip <span className="import-slip-sub">scan a screenshot, paste, or attach a link</span> <span aria-hidden="true">{importOpen ? '▴' : '▾'}</span>
        </button>
        <div className="scan-cta" id="import-slip-panel" hidden={!importOpen}>
          <p className="scan-cta-body">
            Screenshot it, then choose it below (a long slip can be two or three screenshots - pick them together)
            <span className="scan-cta-paste-hint"> - or paste it, Ctrl+V / ⌘V</span>. We'll try to read the game, odds and stake - it can get things wrong, so check each one before you save.
          </p>
          <label className="btn btn-secondary scan-cta-button">
            {scanning
              ? `${scanPart?.retry ? 'Taking a second look' : 'Reading your slip'}${scanPart?.total > 1 ? ` (${scanPart.index} of ${scanPart.total})` : ''}…${scanPct > 0 ? ` ${scanPct}%` : ''}`
              : 'Choose a photo'}
            <input type="file" accept="image/*" multiple onChange={handleScan} disabled={scanning} className="scan-cta-input" />
          </label>
          <button type="button" className="btn btn-ghost scan-cta-paste" onClick={pasteFromClipboard} disabled={scanning}>
            Paste a copied screenshot
          </button>
          {scanReview && !scanning && (
            <ScanReview
              review={scanReview}
              onEnterByHand={() => {
                // Keeps the odds and stake that were read; opens the Event / Market / Selection boxes with the slip's own lines to tap in.
                setShowHand(true)
                setImportOpen(true)
                // One clear "A v B" line is the game; more than one is a guess, so those are left for the person to tap.
                const games = usableScanLines(rawText).filter((l) => /^.{2,}\s(?:v|vs\.?)\s.{2,}$/i.test(l))
                if (games.length === 1 && !event.trim()) {
                  setEvent(games[0].slice(0, 120))
                  setScanPrefill({ event: true })
                }
                // The boxes sit below the scan card: bring them (and the lines to tap) into view.
                setTimeout(() => document.querySelector('.sheet .hand-legs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
              }}
              hasLines={usableScanLines(rawText).length > 0}
              reportState={reportState}
              onReport={async () => {
                setReportState('sending')
                try {
                  await dataStore.logScanReport({ text: rawText, parsed: scanReview.parsed })
                  setReportState('sent')
                } catch {
                  setReportState('failed')
                }
              }}
            />
          )}
          {rawText && (
            <details className="ocr-raw-text" open={scanEmptyGuess}>
              <summary>The text we picked up from your slip (to compare against)</summary>
              <pre>{rawText}</pre>
            </details>
          )}
          <div className="bet-link-paste">
            {betLink ? (
              <p className="hint bet-link-attached">
                {betLink.bookmaker} link attached.{' '}
                <button type="button" className="link-button" onClick={() => { setBetLink(null); setLinkMsg(null) }}>
                  Remove
                </button>
              </p>
            ) : (
              <label className="field">
                <span>Attach a bet link (we can't read bets from links yet)</span>
                <input
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  onPaste={(e) => {
                    const t = e.clipboardData?.getData('text')
                    if (t) {
                      e.preventDefault()
                      handleBetLink(t)
                    }
                  }}
                  onBlur={() => linkInput && handleBetLink(linkInput)}
                  placeholder="Paste a Bet Share link - your mates get an Open bet link button"
                  inputMode="url"
                  autoComplete="off"
                />
              </label>
            )}
            {linkMsg && <p className="hint" role="status">{linkMsg}</p>}
          </div>
        </div>


        <form onSubmit={bets ? handleSaveSeparate : handleSave}>
          {/* Short fields paired onto rows so the form reads as a tidy block
              rather than a long single column; the free-text event/market/
              selection stay full-width since they hold longer values. */}
          <label className="field">
            <span>Bookmaker</span>
            <select value={bookmaker} onChange={(e) => setBookmaker(e.target.value)}>
              {BOOKMAKERS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              <option value="Other">Other</option>
            </select>
          </label>
          {bets ? (
            <div className="separate-bets">
              <p className="hint legs-note">
                {bets.length === 1 && bets[0].odds
                  ? `Found one bet with ${bets[0].legs.length} selections. Check the price and stake below.`
                  : `Found ${bets.length} ${bets.length === 1 ? 'bet' : 'separate bets'} on that screen. A bookmaker's list often doesn't show prices or stakes, so add each bet's odds (and stake) from the bet itself.`}{' '}
                <button type="button" className="link-button" onClick={() => setBets(null)}>
                  Actually it's one accumulator
                </button>
              </p>
              {bets.map((b, i) => (
                <div key={i} className="separate-bet">
                  <div className="separate-bet-head">
                    <strong>Bet {i + 1}</strong>
                    <button type="button" className="btn btn-ghost btn-small" disabled={saving} onClick={() => setBets((list) => list.filter((_, idx) => idx !== i))} aria-label={`Remove bet ${i + 1}`}>
                      Remove
                    </button>
                  </div>
                  <label className="field">
                    <span>Event</span>
                    <input value={b.event} disabled={saving} maxLength={120} placeholder="Type the game" onChange={(e) => setBets((list) => setBetEvent(list, i, e.target.value))} />
                  </label>
                  {b.legs.map((l, k) => (
                    <div key={k} className="separate-bet-leg">
                      <div className="field-row">
                        <label className="field">
                          <span>Market</span>
                          <input value={l.market} disabled={saving} maxLength={80} placeholder="Type the market" onChange={(e) => setBets((list) => setBetLeg(list, i, k, 'market', e.target.value))} />
                        </label>
                        <label className="field">
                          <span>Selection</span>
                          <input value={l.selection} disabled={saving} maxLength={120} placeholder="Type your selection" onChange={(e) => setBets((list) => setBetLeg(list, i, k, 'selection', e.target.value))} />
                        </label>
                      </div>
                      {b.legs.length > 1 && (
                        <p className="separate-bet-leg-actions">
                          <button type="button" className="link-button" disabled={saving} onClick={() => setBets((list) => splitBetLeg(list, i, k))}>
                            Make this its own bet
                          </button>
                          {' · '}
                          <button type="button" className="link-button" disabled={saving} onClick={() => setBets((list) => removeBetLeg(list, i, k))}>
                            Remove this selection
                          </button>
                        </p>
                      )}
                    </div>
                  ))}
                  {b.legs.length > 1 && <p className="hint">These are on the same match, so they were read as one bet builder. If they were separate bets, split them.</p>}
                  {canMergeUp(bets, i) && (
                    <p className="hint">
                      <button type="button" className="link-button" disabled={saving} onClick={() => setBets((list) => mergeBetUp(list, i))}>
                        Combine with the bet above (one bet builder)
                      </button>
                    </p>
                  )}
                  <div className="field-row">
                    <label className="field">
                      <span>{b.legs.length > 1 ? 'Total odds' : 'Odds'}</span>
                      <input value={b.odds} disabled={saving} onChange={(e) => updateBet(i, 'odds', e.target.value)} placeholder="2.50 or 5/2" />
                    </label>
                    <label className="field">
                      <span>Stake (optional)</span>
                      <span className="input-money">
                        <span className="input-money-prefix" aria-hidden="true">£</span>
                        <input type="number" min="0" max="100000" step="0.01" placeholder="0.00" value={b.stake} disabled={saving} onChange={(e) => updateBet(i, 'stake', e.target.value)} />
                      </span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          ) : (
          <>
          {scannedLegs.length > 1 && (
            <p className="hint legs-note">
              <button type="button" className="link-button" onClick={() => setBets(groupLegsByEvent(scannedLegs).map((b) => ({ ...b, odds: '', stake: '' })))}>
                Switch to separate bets
              </button>
            </p>
          )}
          {foldShort ? (
            <p className="hint legs-note">
              This looks like a {foldShort.total}-fold, but only {foldShort.read} selection{foldShort.read === 1 ? '' : 's'} could be read - the rest may be off-screen. Scan the other part too (pick all the screenshots together), or add the missing legs with the total price.
            </p>
          ) : null}
          {legsNote ? (
            <p className="hint legs-note">
              {legsNote < 0
                ? `Found ${-legsNote} selections, but their prices don't add up to the slip's total - one may be off-screen. Scan the rest of the slip too (pick all the screenshots together), or add the missing leg.`
                : scanAcca
                  ? `Found one accumulator with ${legsNote} selections. Check the total price and stake below.`
                  : `Found ${legsNote} selections on that screen. If they're one accumulator, add the total price below. If they're separate bets, remove the extra legs and log them one at a time.`}
            </p>
          ) : null}
          <div className="field-row">
            <label className={`field${needsLook('odds') ? ' field--check' : ''}`}>
              <span>{extraLegs.length ? 'Total odds (whole bet)' : 'Odds'}</span>
              <input value={oddsInput} onChange={(e) => { setOddsInput(e.target.value); setTouched((t) => ({ ...t, odds: true })) }} placeholder="2.50 or 5/2" />
            </label>
            <label className={`field${needsLook('stake') ? ' field--check' : ''}`}>
              <span>Stake (optional)</span>
              <span className="input-money">
                <span className="input-money-prefix" aria-hidden="true">£</span>
                <input type="number" min="0" max="100000" step="0.01" placeholder="0.00" value={stake} onChange={(e) => { setStake(e.target.value); setTouched((t) => ({ ...t, stake: true })) }} />
              </span>
            </label>
          </div>
          {potentialReturn ? (
            <div className="return-preview">
              <span className="return-preview-label">Potential return</span>
              <span className="return-preview-value">£{potentialReturn.toFixed(2)}</span>
            </div>
          ) : null}
          {sanityCheckOn &&
            (bigStake ||
              lossChasing ||
              stakingWarning ||
              (user.stakeLimitAmount && periodSpend !== null && spendNum > 0 && periodSpend + spendNum > user.stakeLimitAmount)) && (
              <div className="sanity-check">
                <p className="sanity-check-title icon-row">
                  <SparkIcon width={15} height={15} /> Heads-up
                </p>
                {user.stakeLimitAmount && periodSpend !== null && spendNum > 0 && periodSpend + spendNum > user.stakeLimitAmount && (
                  <div className="sanity-check-row">
                    <WarningIcon className="icon-lead" /> This would take you to £{(periodSpend + stakeNum).toFixed(2)} of your £
                    {Number(user.stakeLimitAmount).toFixed(2)} {user.stakeLimitPeriod === 'monthly' ? 'monthly' : 'weekly'} limit.
                  </div>
                )}
                {lossChasing && (
                  <div className="sanity-check-row">
                    <EyesIcon className="icon-lead" /> Your last logged bet lost at £{lossChasing.lastStake.toFixed(2)} - this one's{' '}
                    {lossChasing.increasePct}% bigger. No judgement, just flagging it.
                  </div>
                )}
                {stakingWarning && (
                  <div className="sanity-check-row">
                    <RulerIcon className="icon-lead" /> Your staking plan suggests £{stakingWarning.suggestion.toFixed(2)} a bet - this
                    one's {stakingWarning.overPct}% over that.
                  </div>
                )}
                {bigStake && (
                  <div className="sanity-check-row">
                    <TrendUpIcon className="icon-lead" /> That's {bigStake.multiple}x your average stake (£
                    {bigStake.avgStake.toFixed(2)}) - no judgement, just flagging it.
                  </div>
                )}
              </div>
            )}
          </>
          )}
          <label className="field-check free-bet-toggle">
            <input type="checkbox" checked={freeBet} onChange={(e) => setFreeBet(e.target.checked)} />
            <span>This is a free bet (stake isn't returned, a loss costs nothing)</span>
          </label>
          {(
            <div className="share-with">
              <label className="field">
                <span>Share with</span>
                <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">Just me (private Tracker)</option>
                  <option value={PUBLIC}>Everyone (public leaderboard)</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
              {/* A typed-in slip is marked by its poster, so on a public post the "counts on the public leaderboard" line would
                  contradict the hand-marked line: say it once. */}
              {groupId === PUBLIC && !handMarkedBet ? (
                <p className="hint">Anyone on Slipmates can see this bet, and it counts on the public leaderboard for its sport. It can't be taken back once the game starts.</p>
              ) : null}
              {/* Said before posting, not when someone wonders why their win didn't count: a typed-in slip is marked by its
                  poster, and boards leave hand-marked results out unless the group opts in (src/utils/resultVerification.js). */}
              {groupId && handMarkedBet ? (
                <p className="hint hand-marked-heads-up" role="note">
                  {groupId === PUBLIC
                    ? "Anyone on Slipmates can see this slip. Hand-marked results don't count on the public leaderboard."
                    : "Your mates can see this slip, but hand-marked results don't count on the board by default."}
                </p>
              ) : null}
              {groupId ? (
                <label className="field-check">
                  <input type="checkbox" checked={hideStake} onChange={(e) => setHideStake(e.target.checked)} />
                  <span>
                    {groupId === PUBLIC ? 'Keep my stake private (it then won\'t count on the leaderboard)' : 'Keep my stake private (mates see the bet, not the amount)'}
                  </span>
                </label>
              ) : null}
            </div>
          )}
          {junkWarning && (
            <div className="scan-junk-warning" role="status">
              {junkWarning}
            </div>
          )}
          {error && <div className="auth-error">{error}</div>}
          <div className="sheet-actions">
            <button className="btn btn-primary" type="submit" disabled={saving || scanning}>
              {saving ? 'Saving…' : bets ? `${groupId ? 'Post' : 'Save'} ${bets.length} ${bets.length === 1 ? 'bet' : 'bets'}` : groupId === PUBLIC ? 'Post publicly' : groupId ? `Post to ${shortGroupName(groups.find((g) => g.id === groupId)?.name)}` : 'Save to Tracker'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={closeWithCare} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const FIELD_LABEL = { odds: 'Odds', stake: 'Stake', money: 'Maths', legs: 'Selections', selection: 'Game & pick' }

// The short "here's what we read" card under the scan button: a tick per thing read with confidence, a nudge
// (and an outlined field below) for anything that was a guess or couldn't be read, and a way to send the scanned
// text to us when it got it wrong - the text only, not the picture - so that slip layout can be taught.
function ScanReview({ review, reportState, onReport, onEnterByHand, hasLines }) {
  const rows = review.checks.filter((c) => c.level !== 'ok' || c.note)
  const allGood = review.checks.every((c) => c.level === 'ok')
  return (
    <div className={`scan-review${allGood ? ' scan-review--good' : ''}`} role="status">
      <p className="scan-review-title">{allGood ? 'Read it all - quick check' : 'Check what we read'}</p>
      <ul className="scan-review-list">
        {(review.found ?? []).map((f) => (
          <li key={f.label} className="scan-review-ok">
            <span aria-hidden="true">✓</span> {f.label}: {f.value}
          </li>
        ))}
        {review.odds ? (
          <li className="scan-review-ok">
            <span aria-hidden="true">✓</span> Odds {review.odds}
          </li>
        ) : null}
        {review.stake ? (
          <li className="scan-review-ok">
            <span aria-hidden="true">✓</span> Stake £{review.stake}
          </li>
        ) : null}
        {review.moneyConfirmed ? (
          <li className="scan-review-ok">
            <span aria-hidden="true">✓</span> Stake x odds matches the return on the slip
          </li>
        ) : null}
        {rows.map((c) => (
          <li key={c.field + c.level} className={c.level === 'ok' ? 'scan-review-ok' : 'scan-review-look'}>
            <span aria-hidden="true">{c.level === 'ok' ? '✓' : '!'}</span> <b>{FIELD_LABEL[c.field]}:</b> {c.note}
          </li>
        ))}
      </ul>
      {review.checks.some((c) => c.field === 'selection' && c.level !== 'ok') && (
        <button type="button" className="btn btn-secondary btn-small scan-review-hand" onClick={onEnterByHand}>
          {hasLines ? 'Use the text from my slip' : 'Enter the game by hand'}
        </button>
      )}
      {reportState === 'sent' ? (
        <p className="hint">Thanks - sent. We'll teach it that slip.</p>
      ) : (
        <button type="button" className="link-button scan-review-report" disabled={reportState === 'sending'} onClick={onReport}>
          {reportState === 'failed' ? "Couldn't send - try again" : 'Got it wrong? Send this scan so we can fix it'}
        </button>
      )}
    </div>
  )
}
