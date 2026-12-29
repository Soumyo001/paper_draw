/**
 * Creates a canvas to draw on, as `{ canvas, ctx }`.
 *
 * It lives in main memory rather than on the graphics card. Drawings change in small dabs
 * and their tiles are copied out every frame; on the graphics card, every copy would have
 * to wait for it to catch up.
 */
export function createSurface({ width, height }) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}
