// Common mailbox-domain typos seen on sign-up. Two of eleven live accounts used @gmailcom / @gmail.con
// and were auto-confirmed, so the address never received anything. This only suggests a correction -
// it never rewrites the field unless the person taps the suggestion.

const DOMAIN_TYPOS = {
  gmailcom: 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmail.cim': 'gmail.com',
  'gmail.comm': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.couk': 'gmail.com',
  hotmailcom: 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'hotmail.cm': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  hotmailcouk: 'hotmail.co.uk',
  outlookcom: 'outlook.com',
  'outlook.con': 'outlook.com',
  'outlook.cm': 'outlook.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  yahoocom: 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahoo.cm': 'yahoo.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  icloudcom: 'icloud.com',
  'icloud.con': 'icloud.com',
  'icloud.cm': 'icloud.com',
  'iclod.com': 'icloud.com',
  livecom: 'live.com',
  'live.con': 'live.com',
  'live.co': 'live.com'
}

const MISSING_DOT = /^(gmail|googlemail|hotmail|outlook|yahoo|icloud|live|msn|aol)(com|co\.uk)$/i

/**
 * If the email's domain looks like a common typo, return the address they probably meant.
 * Returns null when the domain looks fine or the value isn't an email yet.
 * @param {string} email
 * @returns {string|null}
 */
export function suggestEmailCorrection(email) {
  const raw = String(email ?? '').trim()
  const at = raw.lastIndexOf('@')
  if (at < 1 || at === raw.length - 1) return null
  const local = raw.slice(0, at)
  const domain = raw.slice(at + 1).toLowerCase()
  if (!local || /\s/.test(local) || /\s/.test(domain)) return null

  const mapped = DOMAIN_TYPOS[domain]
  if (mapped) return `${local}@${mapped}`

  const missing = domain.match(MISSING_DOT)
  if (missing) return `${local}@${missing[1].toLowerCase()}.${missing[2].toLowerCase()}`

  // "gmail.com.uk" isn't a real Gmail domain; people mean gmail.com.
  if (domain === 'gmail.co.uk') return `${local}@gmail.com`

  return null
}
