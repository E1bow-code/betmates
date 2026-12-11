// Themed group contests for the big dates in the betting calendar. A template is just a name and a fixed
// window handed to the existing Tournaments feature (src/components/GroupTournamentSection.jsx), which
// already scores a group over any [startsAt, endsAt] - bets count when they SETTLE inside the window.
//
// Dates were checked against the organisers' own announcements (Dec 2026):
//   Six Nations: Fri 5 Feb - Sat 13 Mar 2027 | Cheltenham Festival: Tue 16 - Fri 19 Mar 2027
//   Grand National meeting: Thu 8 - Sat 10 Apr 2027 (the race is Saturday 10th)
//   Premier League final day: Sun 30 May 2027
// The festive window is ours, not a fixture list: Boxing Day to New Year's Day.
// Windows run 00:00 UTC on the first day to 23:59:59 UTC on the last.

const day = (y, m, d, end = false) => new Date(Date.UTC(y, m - 1, d, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0)).toISOString()

export const EVENT_TEMPLATES = [
  { key: 'festive-2026', name: 'Festive football', blurb: 'Boxing Day to New Year', startsAt: day(2026, 12, 26), endsAt: day(2027, 1, 1, true) },
  { key: 'six-nations-2027', name: 'Six Nations 2027', blurb: 'Fri 5 Feb - Sat 13 Mar', startsAt: day(2027, 2, 5), endsAt: day(2027, 3, 13, true) },
  { key: 'cheltenham-2027', name: 'Cheltenham Festival 2027', blurb: 'Tue 16 - Fri 19 Mar', startsAt: day(2027, 3, 16), endsAt: day(2027, 3, 19, true) },
  { key: 'grand-national-2027', name: 'Grand National 2027', blurb: 'Thu 8 - Sat 10 Apr', startsAt: day(2027, 4, 8), endsAt: day(2027, 4, 10, true) },
  { key: 'pl-final-day-2027', name: 'Premier League final day', blurb: 'Sunday 30 May', startsAt: day(2027, 5, 30), endsAt: day(2027, 5, 30, true) }
]

const DAY_MS = 24 * 60 * 60 * 1000
// Only offered shortly before (or while) they run: a group can have one tournament at a time, so a contest
// scheduled months out would block the weekly ones in between.
export const OFFER_DAYS_AHEAD = 21

export function upcomingTemplates(now = Date.now(), templates = EVENT_TEMPLATES) {
  return templates
    .filter((t) => new Date(t.endsAt).getTime() > now && new Date(t.startsAt).getTime() - now <= OFFER_DAYS_AHEAD * DAY_MS)
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
}

export function formatWindow(startsAt, endsAt) {
  const f = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return f(startsAt) === f(endsAt) ? f(startsAt) : `${f(startsAt)} - ${f(endsAt)}`
}
