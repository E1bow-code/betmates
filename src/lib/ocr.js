// Lazy-loads tesseract.js only when a photo import is actually attempted -
// it's a multi-MB WASM OCR engine, no business sitting in the main bundle
// (see CLAUDE.md's code-splitting note) for the vast majority of sessions
// that never touch this feature. Runs entirely in the browser: no server,
// no API key, nothing to degrade if unconfigured - matches the rest of the
// app's zero-backend-keys contract, just for a client-side capability
// instead of a missing env var.

// Most bookmaker apps default to a dark theme (light text on a dark
// background) - confirmed live with a real William Hill "My Bets"
// screenshot that came back with no odds/stake at all despite clean,
// readable text (a plain "2/1" and "Stake: £20.00"). Tesseract is trained
// on the opposite - dark text on light paper - and reads light-on-dark
// screenshots very poorly. Sampling the image's average luminance and
// inverting when it's genuinely dark fixes this without touching an
// already-light slip (a paper betting-shop slip, or a light-themed app).
async function preprocessForOcr(imageFile, maxSide = MAX_OCR_SIDE) {
  const bitmap = await createImageBitmap(imageFile)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { data } = imageData

  let total = 0
  for (let i = 0; i < data.length; i += 4) {
    total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  }
  const avgLuminance = total / (data.length / 4)

  if (avgLuminance < 128) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i]
      data[i + 1] = 255 - data[i + 1]
      data[i + 2] = 255 - data[i + 2]
    }
    ctx.putImageData(imageData, 0, 0)
  }
  return canvas
}

// Longest side we OCR at. A phone screenshot is ~1080x2400 (2.6MP) and
// recognition time scales with pixel count - on a mid-range phone an
// un-resized screenshot can take the better part of a minute, which reads as
// "it doesn't work". Never upscales; slip text is already large enough.
const MAX_OCR_SIDE = 2200

function assetUrl(path) {
  // Absolute: tesseract runs its worker from a blob: URL, where a relative
  // path would resolve against the blob and fail.
  return new URL(path, window.location.origin).href
}

function runOcr(Tesseract, source, corePath, onProgress) {
  return Tesseract.recognize(source, 'eng', {
    // Self-hosted (scripts/copy-ocr-assets.mjs) rather than the jsDelivr default.
    workerPath: assetUrl('/tesseract/worker.min.js'),
    corePath,
    langPath: assetUrl('/tesseract/lang'),
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') onProgress?.(m.progress)
    }
  })
}

// Tesseract rejects with plain strings as often as Errors, and the toast only ever showed
// "Couldn't read that photo" - so a failure on one phone was undiagnosable. Keep the reason.
function describeFailure(err) {
  const text = typeof err === 'string' ? err : err?.message || String(err ?? '')
  return text.replace(/\s+/g, ' ').slice(0, 120)
}

// onProgress(0..1) fires while recognising so the UI can show it isn't stuck.
//
// Two attempts. The first lets tesseract pick the fastest WASM core for the device (relaxed SIMD ->
// SIMD -> plain). Some iPhones report a feature they then can't run, which surfaces as a generic
// failure, so a failed first try is repeated on the plain core with a smaller image (less memory)
// before giving up. If both fail the error says why.
export async function recognizeSlipText(imageFile, onProgress) {
  const { default: Tesseract } = await import('tesseract.js')
  // Falls back to the raw file on any preprocessing failure (an
  // unsupported browser, a corrupt image) - never worth losing the whole
  // scan over a best-effort contrast fix.
  const source = await preprocessForOcr(imageFile).catch(() => imageFile)
  try {
    const {
      data: { text }
    } = await runOcr(Tesseract, source, assetUrl('/tesseract/core'), onProgress)
    return text
  } catch (firstErr) {
    try {
      const small = await preprocessForOcr(imageFile, 1400).catch(() => imageFile)
      const {
        data: { text }
      } = await runOcr(Tesseract, small, assetUrl('/tesseract/core/tesseract-core-lstm.wasm.js'), onProgress)
      return text
    } catch (secondErr) {
      throw new Error(`Couldn't read that photo - fill the details in below instead (${describeFailure(secondErr) || describeFailure(firstErr)})`)
    }
  }
}
