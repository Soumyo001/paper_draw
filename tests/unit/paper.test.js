import { describe, expect, test, vi } from 'vitest';
import { Vector3 } from 'three';
import { Paper, RESOLUTION } from '../../src/paper.js';
import { createSurface } from '../../src/surface.js';
import { addWetInk } from '../../src/wet.js';
import { createLayers, drawStroke, pixel } from './helpers.js';

const blank = createSurface({ width: 20, height: 14 });
blank.ctx.fillStyle = 'white';
blank.ctx.fillRect(0, 0, 20, 14);
const NO_LAMP = { point: new Vector3(), power: 0 };
const LAMP = { point: new Vector3(1, 0, 1), power: 1 };

function createPaper() {
  const layers = createLayers();
  const uploader = { upload: vi.fn(), finish: vi.fn() };
  const paper = new Paper(blank.canvas, layers, uploader);
  const update = (options) => paper.update({ ghost: null, replay: null, replayed: [], lamp: NO_LAMP, under: [], ...options });
  const shown = { canvas: paper.mesh.material.map.image, ctx: paper.mesh.material.map.image.getContext('2d') };
  return { layers, uploader, paper, update, shown };
}
const LINE = [[0.1, 0.5], [0.9, 0.5]];
const isRed = ([red, green]) => red > 200 && green < 80;

describe('the paper', () => {
  test('shows the active layer', () => {
    const { layers, update, shown } = createPaper();
    drawStroke(layers.active, 'red', ...LINE);
    update();
    expect(isRed(pixel(shown, 0.5, 0.5))).toBe(true);
    layers.select(layers.layers[1]);
    update();
    expect(pixel(shown, 0.5, 0.5)).toEqual([255, 255, 255, 255]);
  });

  test('uploads only the parts that changed', () => {
    const { layers, update, uploader } = createPaper();
    update();
    update();
    expect(uploader.upload).not.toHaveBeenCalled();
    const { marks } = drawStroke(layers.active, 'red', [0.18, 0.92], [0.19, 0.92], { pieces: 1 });
    layers.markPainted(marks[0]);
    update();
    expect(uploader.upload).toHaveBeenCalledOnce();
    expect(uploader.upload.mock.calls[0].slice(2)).toEqual([256, 0]);
    expect(uploader.finish).toHaveBeenCalledOnce();
  });

  test('lets another layer show through faintly', () => {
    const { layers, update, shown } = createPaper();
    drawStroke(layers.layers[1], 'black', ...LINE);
    update({ ghost: layers.layers[1] });
    const [value] = pixel(shown, 0.5, 0.5);
    expect(value).toBeGreaterThan(190);
    expect(value).toBeLessThan(215);
  });

  test('has a faint bump where something lies underneath', () => {
    const { update, shown, uploader } = createPaper();
    const under = [{ name: 'coin', x: 1000, y: 700 }];
    const isFlat = () => {
      const { data } = shown.ctx.getImageData(800, 500, 400, 400);
      return data.every((value) => value === 255);
    };
    update();
    expect(isFlat()).toBe(true);
    update({ under });
    expect(isFlat()).toBe(false);
    expect(shown.ctx.getImageData(800, 500, 400, 400).data.every((value) => value > 200)).toBe(true);
    // It's only drawn again when it changes.
    update({ under: [...under] });
    expect(uploader.upload).not.toHaveBeenCalled();
    update({ under: [{ ...under[0], x: 1700 }] });
    expect(isFlat()).toBe(true);
  });

  test('shows a replay instead of the layer', () => {
    const { layers, update, shown, uploader } = createPaper();
    drawStroke(layers.active, 'black', ...LINE);
    const replay = createSurface(RESOLUTION);
    update({ replay: replay.canvas });
    expect(pixel(shown, 0.5, 0.5)).toEqual([255, 255, 255, 255]);
    const { marks } = drawStroke({ ...replay, strokes: [] }, 'red', [0.18, 0.92], [0.19, 0.92], { pieces: 1 });
    update({ replay: replay.canvas, replayed: marks });
    expect(uploader.upload).toHaveBeenCalledOnce();
  });

  test('lets the shine of wet ink fade', () => {
    const { layers, update, uploader } = createPaper();
    let seconds = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => seconds * 1000);
    const { marks } = drawStroke(layers.active, 'red', [0.18, 0.92], [0.19, 0.92], { pieces: 1 });
    addWetInk(layers.active, marks[0], seconds, false);
    update();
    seconds += 0.01;
    update();
    seconds += 16;
    update();
    expect(uploader.upload).toHaveBeenCalledOnce();
  });
});

describe('the UV lamp', () => {
  /** Compiles the material the way Three.js does, to get at what the shader sees. */
  function uniformsOf(paper) {
    const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <emissivemap_fragment>' };
    paper.mesh.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('secretInk');
    return shader.uniforms;
  }

  test('shows secret ink on the layer that has some', () => {
    const { layers, update, paper } = createPaper();
    const { lamp, secretInk } = uniformsOf(paper);
    update({ lamp: LAMP });
    expect(lamp.value.toArray()).toEqual([0.6, 0.5 - 1 / 7, 1]);
    expect(secretInk.value.image.width).toBe(1);

    layers.addSecret();
    drawStroke(layers.active, 'secret', ...LINE);
    update({ lamp: LAMP });
    const { image } = secretInk.value;
    const secret = { canvas: image, ctx: image.getContext('2d') };
    expect(Math.max(...pixel(secret, 0.5, 0.5).slice(0, 3))).toBeGreaterThan(100);
    expect(pixel(secret, 0.5, 0.8)).toEqual([0, 0, 0, 255]);

    layers.select(layers.layers[1]);
    update({ lamp: LAMP });
    expect(pixel(secret, 0.5, 0.5)).toEqual([0, 0, 0, 255]);
    update({ lamp: LAMP, replay: createSurface(RESOLUTION).canvas });
    expect(pixel(secret, 0.5, 0.5)).toEqual([0, 0, 0, 255]);
  });
});

describe('an image', () => {
  test('has the drawing on paper, in the size and format that was asked for', async () => {
    const { layers, paper } = createPaper();
    drawStroke(layers.active, 'red', ...LINE);
    const blob = await paper.toBlob('image/jpeg', 2);
    expect(blob.type).toBe('image/jpeg');
    const image = await createImageBitmap(blob);
    expect([image.width, image.height]).toEqual([4096, 2868]);
    const surface = createSurface({ width: 4096, height: 2868 });
    surface.ctx.drawImage(image, 0, 0);
    expect(isRed(pixel(surface, 0.5, 0.5))).toBe(true);
    expect(pixel(surface, 0.5, 0.8)[0]).toBeGreaterThan(250);
  });

  test('may be too large for the browser', async () => {
    const { paper } = createPaper();
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(null));
    await expect(paper.toBlob('image/png', 4)).rejects.toThrow('that large');
  });

  test('of a page can be drawn in any size', () => {
    const { layers, paper } = createPaper();
    drawStroke(layers.active, 'red', ...LINE);
    const page = createSurface({ width: 1000, height: 700 });
    paper.drawPage(page.ctx, layers.active, 1000, 700);
    expect(pixel(page, 0.5, 0.5)[1]).toBeLessThan(200);
    expect(pixel(page, 0.5, 0.8)).toEqual([255, 255, 255, 255]);
  });
});
