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
 * Encodes a video, one frame at a time.
 *
 * @param drawFrame `(ctx, index, width, height)` paints one frame. It may return `false`
 *   to cancel, in which case the result is null.
 * @param onProgress called with a fraction from 0 to 1
 */
export async function createVideo({ frameCount, frameRate, drawFrame, onProgress }) {
  const { codec, format, extension } = await chooseFormat();

  const canvas = Object.assign(document.createElement('canvas'), SIZE);
  const ctx = canvas.getContext('2d', { alpha: false });
  const target = new BufferTarget();
  const output = new Output({ format, target });
  const source = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH });

  output.addVideoTrack(source, { frameRate });
  await output.start();
  try {
    for (let i = 0; i < frameCount; i++) {
      if (drawFrame(ctx, i, SIZE.width, SIZE.height) === false) {
        await output.cancel();
        return null;
      }
      await source.add(i / frameRate, 1 / frameRate);
      onProgress((i + 1) / frameCount);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel();
    throw error;
  }

  return { blob: new Blob([target.buffer], { type: format.mimeType }), extension };
}
