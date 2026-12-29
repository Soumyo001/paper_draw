import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
} from 'mediabunny';

// Small enough for every common decoder, in the sheet's 10:7 proportions.
const SIZE = { width: 1440, height: 1008 };
const MIN_FRAME_RATE = 24;
const MIN_SECONDS = 3;

/** H.264 in MP4 plays nearly everywhere; WebM is for browsers that can't encode it. */
async function chooseFormat() {
  if ('VideoEncoder' in window) {
    const options = { ...SIZE, quality: QUALITY_HIGH };
    const h264 = await getFirstEncodableVideoCodec(['avc'], options);
    if (h264) return { codec: h264, format: new Mp4OutputFormat(), extension: 'mp4' };
    const open = await getFirstEncodableVideoCodec(['vp9', 'vp8'], options);
    if (open) return { codec: open, format: new WebMOutputFormat(), extension: 'webm' };
  }
  throw new Error("This browser can't create videos. Try a recent Chrome, Edge, Safari or Firefox.");
}

/**
 * Encodes pages as a video, showing `speed` pages per second. Short animations are
 * repeated until the video lasts a few seconds.
 *
 * @param drawPage `(ctx, page, width, height)` paints one page
 * @param onProgress called with a fraction from 0 to 1
 */
export async function createVideo({ pages, speed, drawPage, onProgress }) {
  const { codec, format, extension } = await chooseFormat();

  const canvas = Object.assign(document.createElement('canvas'), SIZE);
  const ctx = canvas.getContext('2d', { alpha: false });
  const target = new BufferTarget();
  const output = new Output({ format, target });
  const source = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH });

  // Players dislike very low frame rates, so each page spans several frames.
  const framesPerPage = Math.ceil(MIN_FRAME_RATE / speed);
  const frameRate = speed * framesPerPage;
  const loops = Math.ceil((MIN_SECONDS * speed) / pages.length);
  const pageCount = loops * pages.length;

  output.addVideoTrack(source, { frameRate });
  await output.start();
  try {
    for (let i = 0; i < pageCount; i++) {
      drawPage(ctx, pages[i % pages.length], SIZE.width, SIZE.height);
      for (let j = 0; j < framesPerPage; j++) {
        await source.add((i * framesPerPage + j) / frameRate, 1 / frameRate);
      }
      onProgress((i + 1) / pageCount);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel();
    throw error;
  }

  return { blob: new Blob([target.buffer], { type: format.mimeType }), extension };
}
