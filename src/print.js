import { RESOLUTION } from './paper.js';
import { addScrap } from './scrap.js';

/** The sheet is as large as A4, so this is a centimetre on it, in pixels. */
const CM = RESOLUTION.width / 29.7;
/** How long the longer side of a print is at first, in centimetres. */
export const USUAL_SIZE = 12;
/** The white border, as a share of the longer side. */
const BORDER = 0.035;
/** Photos have so much detail that this can't be seen, but it halves what has to be sent. */
const QUALITY = 0.86;

/** How large a print of a picture can be, so that it fits onto the sheet, in whole centimetres. */
export function largestPrint({ naturalWidth, naturalHeight }) {
  const side = Math.max(naturalWidth, naturalHeight);
  return Math.floor(Math.min((RESOLUTION.width * side) / naturalWidth, (RESOLUTION.height * side) / naturalHeight) / CM);
}

/**
 * Prints a picture on paper with a white border, which makes it a piece like those that the
 * scissors cut out. Returns its name. Nothing else that was in the file is kept, such as where
 * a photo was taken.
 */
export async function printPhoto(photo, size) {
  const { naturalWidth, naturalHeight } = photo;
  const side = size * CM;
  const scale = side / Math.max(naturalWidth, naturalHeight);
  const even = (length) => Math.max(Math.round(length / 2) * 2, 2);
  const [width, height] = [even(naturalWidth * scale), even(naturalHeight * scale)];

  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fcfaf5';
  ctx.fillRect(0, 0, width, height);
  // Very long pictures would have no room left between their borders.
  const border = Math.min(Math.round(side * BORDER), Math.floor(Math.min(width, height) / 4));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, border, border, width - border * 2, height - border * 2);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  return addScrap({
    width,
    height,
    outline: [[0, 0], [width, 0], [width, height], [0, height]],
    image: new Uint8Array(await blob.arrayBuffer()),
    secret: null,
  });
}
