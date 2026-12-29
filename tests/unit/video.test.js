import { ALL_FORMATS, BlobSource, getFirstEncodableVideoCodec, Input } from 'mediabunny';
import { describe, expect, test, vi } from 'vitest';
import { createVideo } from '../../src/video.js';

// Lets tests pretend that the browser can encode something else.
vi.mock('mediabunny', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, getFirstEncodableVideoCodec: vi.fn(original.getFirstEncodableVideoCodec) };
});

const film = (options) => ({
  frameCount: 12,
  frameRate: 24,
  drawFrame(ctx, i, width, height) {
    ctx.fillStyle = `rgb(${i * 20}, 0, 0)`;
    ctx.fillRect(0, 0, width, height);
  },
  onProgress: () => {},
  ...options,
});

describe('a video', () => {
  test('has the right length and size', async () => {
    const onProgress = vi.fn();
    const { blob, extension } = await createVideo(film({ onProgress }));
    expect(['mp4', 'webm']).toContain(extension);
    expect(onProgress).toHaveBeenCalledTimes(12);
    expect(onProgress).toHaveBeenLastCalledWith(1);

    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
    expect(await input.computeDuration()).toBeCloseTo(0.5, 1);
    const track = await input.getPrimaryVideoTrack();
    expect([track.displayWidth, track.displayHeight]).toEqual([1440, 1008]);
  });

  test('is an MP4 if the browser can make one, and a WebM otherwise', async () => {
    // Test browsers have no H.264, so another codec takes its place in the MP4.
    getFirstEncodableVideoCodec.mockResolvedValueOnce('vp9');
    const mp4 = await createVideo(film({ frameCount: 2 }));
    expect(mp4.extension).toBe('mp4');
    expect(mp4.blob.type).toBe('video/mp4');

    getFirstEncodableVideoCodec.mockResolvedValueOnce(null).mockResolvedValueOnce('vp8');
    const webm = await createVideo(film({ frameCount: 2 }));
    expect(webm.extension).toBe('webm');
    expect(webm.blob.type).toBe('video/webm');
  });

  test('can be cancelled', async () => {
    const drawFrame = vi.fn((ctx, i) => i < 3);
    expect(await createVideo(film({ drawFrame }))).toBeNull();
    expect(drawFrame).toHaveBeenCalledTimes(4);
  });

  test('fails if a frame cannot be drawn', async () => {
    const drawFrame = () => {
      throw new Error('Out of ink');
    };
    await expect(createVideo(film({ drawFrame }))).rejects.toThrow('Out of ink');
  });

  test('is refused if the browser cannot make any', async () => {
    getFirstEncodableVideoCodec.mockResolvedValue(null);
    await expect(createVideo(film())).rejects.toThrow("can't create videos");
    const { VideoEncoder } = window;
    delete window.VideoEncoder;
    await expect(createVideo(film())).rejects.toThrow("can't create videos");
    window.VideoEncoder = VideoEncoder;
  });
});
