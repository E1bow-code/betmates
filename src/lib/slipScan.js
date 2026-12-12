import { recognizeSlipText } from './ocr.js'
import { parseSlipText } from '../utils/betSlipOcr.js'

// How much a read found, so two readings of the same screenshot can be compared. Price and stake are the two
// things a bet can't be logged without, so they count most.
export function scanScore(guess) {
  if (!guess) return 0
  return (guess.odds ? 3 : 0) + (guess.stake ? 3 : 0) + Math.min(guess.legs?.length ?? 0, 6) + (guess.selection ? 1 : 0) + (guess.event ? 1 : 0) - (guess.checks?.filter((c) => c.level === 'check').length ?? 0) * 0.5
}

// A read that missed the price or the stake is worth a second opinion; one that found both is not.
export function worthRetrying(guess) {
  return !guess.odds || !guess.stake
}

/** Keeps the first reading unless the second one clearly found more. */
export function betterReading(first, second) {
  return scanScore(second.guess) > scanScore(first.guess) ? second : first
}

/**
 * Reads one or several screenshots of a slip. A first, quick pass; and if it missed the price or the stake, a
 * second pass with a different image clean-up and page-reading mode, keeping whichever found more.
 * @param {File[]} files
 * @param {{onProgress?: (pct: number) => void, onPart?: (index: number, total: number, retry: boolean) => void}} [hooks]
 */
export async function scanSlipImages(files, { onProgress, onPart } = {}) {
  const pass = async (retry) => {
    const texts = []
    for (let i = 0; i < files.length; i++) {
      onPart?.(i + 1, files.length, retry)
      texts.push(await recognizeSlipText(files[i], (p) => onProgress?.(Math.round(p * 100)), { retry }))
    }
    const text = texts.join('\n')
    return { text, guess: parseSlipText(text), retried: retry }
  }
  const first = await pass(false)
  if (!worthRetrying(first.guess)) return first
  // The retry is a bonus: if it fails (memory, an unsupported core) the first reading still stands.
  const second = await pass(true).catch(() => null)
  return second ? betterReading(first, second) : first
}
