// Turns whatever photo someone picks into a small square PNG for a group logo: centre-cropped, so a wide photo
// isn't squashed, and scaled to 256px, so a 6MB phone photo becomes a ~50KB logo that loads instantly in every list.
// PNG (not JPEG) so a logo with a transparent background stays transparent.
export const LOGO_SIZE = 256

/** The source rectangle of a centred square crop. Pure, so it's testable without a canvas. */
export function centreSquare(width, height) {
  const side = Math.min(width, height)
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side }
}

/** @param {File|Blob} file @returns {Promise<Blob>} */
export async function toSquareLogo(file) {
  const bitmap = await createImageBitmap(file)
  const { sx, sy, side } = centreSquare(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = LOGO_SIZE
  canvas.height = LOGO_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error("Couldn't read that image.")
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, LOGO_SIZE, LOGO_SIZE)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error("Couldn't prepare that image - try a different one.")
  return blob
}
