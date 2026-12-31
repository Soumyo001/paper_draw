import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { addPlate, Collection, plateNamed } from '../../src/plates.js';
import { Storage } from '../../src/storage.js';
import { cutOut, scrapInk } from '../../src/scrap.js';
import { createLayers, drawStroke, fingerprint, uv, wait } from './helpers.js';

const DATABASE = 'paper-draw';
const connections = [];
let locks;

beforeEach(async () => {
  await done(indexedDB.deleteDatabase(DATABASE));
  const open = indexedDB.open.bind(indexedDB);
  vi.spyOn(indexedDB, 'open').mockImplementation((...args) => {
    const request = open(...args);
    request.addEventListener('success', () => connections.push(request.result));
    return request;
  });
  // A page keeps its lock until it is closed, so only one test can use the real ones.
  locks = vi.spyOn(navigator, 'locks', 'get').mockReturnValue(undefined);
});

afterEach(async () => {
  for (const connection of connections.splice(0)) connection.close();
  await done(indexedDB.deleteDatabase(DATABASE));
});

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function start(layers = createLayers()) {
  const storage = new Storage();
  const collection = new Collection();
  await storage.start(layers, collection);
  return { storage, layers, collection };
}

/** What a page that is opened now would show. */
const reload = async () => (await start()).layers;

async function editDatabase(change) {
  const transaction = connections.at(-1).transaction(['desk', 'layers'], 'readwrite');
  const result = change(transaction.objectStore('layers'), transaction.objectStore('desk'));
  await new Promise((resolve) => (transaction.oncomplete = resolve));
  return result;
}

const pause = () => wait(400);

function hidePage() {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('pieces that were cut out', () => {
  const OUTLINE = [[400, 400], [600, 400], [600, 600], [400, 600]];
  const paint = (color) => (ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 2048, 1434);
  };
  const MARK = { from: uv(0.1, 0.9), to: uv(0.9, 0.1), speed: 1, seconds: 0.5 };
  const middle = ({ ctx }) => [...ctx.getImageData(1000, 700, 1, 1).data];

  test('are saved with what they were glued to, secret ink included', async () => {
    const { layers } = await start();
    const name = await cutOut(OUTLINE, paint('red'), paint('lime'));
    layers.active.strokes.push({ tool: scrapInk({ name, x: 1000, y: 700, angle: 0 }), marks: [MARK] });
    layers.markPainted();
    await pause();
    const [saved] = await editDatabase((store) => done(store.getAll()));
    expect(saved.scraps.map((scrap) => scrap.name)).toEqual([name]);
    const { active } = await reload();
    expect(middle(active)[0]).toBeGreaterThan(245);
    expect(middle(active.secret)[1]).toBeGreaterThan(245);
  });

  test('are not lost while they are loose, wherever they lie', async () => {
    const { layers } = await start();
    const name = await cutOut(OUTLINE, paint('red'), null);
    const lieAt = (x) => layers.setLoose({ tool: scrapInk({ name, x, y: 700, angle: 0 }), marks: [MARK] });
    lieAt(300);
    await pause();
    lieAt(1000);
    await pause();
    const first = (await reload()).active;
    expect(first.strokes).toHaveLength(1);
    expect(middle(first)[0]).toBeGreaterThan(245);
    expect(first.ctx.getImageData(300, 700, 1, 1).data[3]).toBe(0);
    // Here, it's still loose, until it's thrown away.
    expect(layers.active.strokes).toHaveLength(0);
    layers.setLoose(null);
    await pause();
    expect((await reload()).active.strokes).toHaveLength(0);
  });
});

describe("people's own pictures", () => {
  const plate = { photo: false, width: 2, height: 2, levels: new Uint8Array([0, 15, 15, 0]) };

  test('stay in the drawer', async () => {
    const { collection } = await start();
    const name = await addPlate(plate);
    collection.add(name);
    await pause();
    const again = await start();
    expect(again.collection.names).toEqual([name]);
    const saved = await editDatabase((_, desk) => done(desk.get('plates')));
    expect(saved).toEqual([{ name, ...plate }]);
    again.collection.remove(name);
    await pause();
    expect((await start()).collection.names).toEqual([]);
  });

  test('stay with the drawings that need them when they leave the drawer', async () => {
    const { layers } = await start();
    const name = await addPlate({ ...plate, levels: new Uint8Array([1, 2, 3, 4]) });
    drawStroke(layers.active, `pencil:${name},1000,700`, [0.45, 0.5], [0.55, 0.5], { speed: 9 });
    layers.markPainted();
    await pause();
    const [saved] = await editDatabase((store) => done(store.getAll()));
    expect(saved.plates).toEqual([{ name, ...plateNamed(name) }]);
    const copy = await reload();
    expect(fingerprint(copy.layers[0])).toBe(fingerprint(layers.layers[0]));
  });
});

test('large drawings report how far they are', async () => {
  const { layers } = await start();
  drawStroke(layers.active, 'red', [0.1, 0.1], [0.9, 0.9], { pieces: 4000 });
  layers.markPainted();
  await pause();
  const progress = [];
  await new Storage().start(createLayers(), new Collection(), (done) => progress.push(done));
  expect(progress).toEqual([0.375, 0.75]);
});

describe('saved layers', () => {
  test('from before there were plates can still be read', async () => {
    const { layers } = await start();
    drawStroke(layers.active, 'red', [0.1, 0.1], [0.9, 0.9]);
    layers.markPainted();
    await pause();
    await editDatabase(async (store, desk) => {
      desk.delete('plates');
      const { order } = await done(desk.get('desk'));
      const { plates, ...old } = await done(store.get(order[0]));
      expect(plates).toEqual([]);
      store.put(old, order[0]);
    });
    expect(fingerprint((await reload()).layers[0])).toBe(fingerprint(layers.layers[0]));
  });

  test('come back the way they were', async () => {
    const { layers } = await start();
    layers.addSecret();
    drawStroke(layers.active, 'red', [0.1, 0.1], [0.9, 0.9]);
    drawStroke(layers.active, 'secret', [0.1, 0.5], [0.9, 0.5]);
    drawStroke(layers.active, 'finger', [0.5, 0.4], [0.5, 0.6], { strength: 0.7 });
    layers.active.strokes.push({ tool: 'red', marks: [] });
    layers.rename(layers.active, 'Sky');
    layers.active.origin = 'key-of-a-plane';
    layers.add();
    await pause();

    const copy = await reload();
    expect(copy.layers.map(({ name }) => name)).toEqual(['Sky', 'Layer 2', 'Layer 3', 'Layer 4']);
    expect(copy.active).toBe(copy.layers[3]);
    expect(fingerprint(copy.layers[0])).toBe(fingerprint(layers.layers[0]));
    expect(fingerprint(copy.layers[0].secret)).toBe(fingerprint(layers.layers[0].secret));
    expect(copy.layers[0].strokes).toHaveLength(3);
    expect(copy.layers.map(({ origin }) => origin)).toEqual(['key-of-a-plane', null, null, null]);
    copy.add();
    expect(copy.active.name).toBe('Layer 5');
    await pause();
  });

  test('are only written if they changed', async () => {
    const { layers } = await start();
    drawStroke(layers.active, 'red', [0.1, 0.1], [0.9, 0.9]);
    layers.markPainted();
    await pause();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    drawStroke(layers.active, 'blue', [0.1, 0.1], [0.9, 0.9]);
    layers.markPainted();
    await pause();
    const written = put.mock.calls.filter(([value]) => value.strokes);
    expect(written).toHaveLength(1);
    expect(written[0][0].strokes.map(({ tool }) => tool)).toEqual(['red', 'blue']);
  });

  test('grow with a stroke that was saved halfway', async () => {
    const { layers } = await start();
    const stroke = drawStroke(layers.active, 'red', [0.1, 0.1], [0.2, 0.2]);
    layers.markPainted();
    await pause();
    stroke.marks.push(...stroke.marks);
    layers.markPainted();
    await pause();
    expect((await reload()).active.strokes[0].marks).toHaveLength(40);
  });

  test('are deleted with the layer, and saved again when it returns', async () => {
    const { layers } = await start();
    const [first] = layers.layers;
    layers.markPainted();
    await pause();
    layers.remove(first);
    await pause();
    expect((await reload()).layers).toHaveLength(2);
    layers.restore(first, 0);
    await pause();
    expect((await reload()).layers.map(({ name }) => name)).toEqual(['Layer 1', 'Layer 2', 'Layer 3']);
  });

  test('that are missing are skipped', async () => {
    const { layers } = await start();
    layers.select(layers.layers[2]);
    await pause();
    await editDatabase((store) => store.delete(1));
    const copy = await reload();
    expect(copy.layers.map(({ name }) => name)).toEqual(['Layer 2', 'Layer 3']);
    expect(copy.active).toBe(copy.layers[0]);
  });

  test('that are all missing leave a fresh desk', async () => {
    const { layers } = await start();
    layers.markPainted();
    await pause();
    await editDatabase((store) => store.clear());
    expect((await reload()).layers).toHaveLength(3);
  });
});

describe('saving', () => {
  test('does not wait forever while someone keeps drawing', async () => {
    const { layers } = await start();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    layers.markPainted();
    now += 6000;
    layers.markPainted();
    await wait(50);
    expect(put).toHaveBeenCalled();
  });

  test.each([
    ['is hidden', hidePage],
    ['is closed', () => window.dispatchEvent(new Event('pagehide'))],
  ])('happens at once when the page %s', async (_, leave) => {
    const { layers } = await start();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    leave();
    expect(put).not.toHaveBeenCalled();
    layers.markPainted();
    leave();
    expect(put).toHaveBeenCalled();
    await wait(50);
  });

  test('does not hurry when the page is shown again', async () => {
    const { layers } = await start();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    layers.markPainted();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(put).not.toHaveBeenCalled();
    await pause();
  });

  test('that failed is reported, and made up for later', async () => {
    const { layers, storage } = await start();
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    const commit = vi.spyOn(IDBTransaction.prototype, 'commit').mockImplementation(function () {
      this.abort();
    });
    drawStroke(layers.active, 'red', [0.1, 0.1], [0.9, 0.9]);
    layers.markPainted();
    await pause();
    expect(storage.state).toBe('failed');
    expect(report).toHaveBeenCalled();

    commit.mockRestore();
    layers.markPainted();
    await pause();
    expect(storage.state).toBe('saved');
    expect((await reload()).active.strokes).toHaveLength(1);
  });
});

describe('the database', () => {
  test('may be refused by the browser', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    indexedDB.open.mockImplementation(() => {
      const request = { error: new Error('Not allowed') };
      setTimeout(() => request.onerror());
      return request;
    });
    const { storage } = await start();
    expect(storage.state).toBe('failed');
  });

  test('is only used by the first tab', async () => {
    locks.mockRestore();
    const first = await start();
    const second = await start();
    expect(first.storage.state).toBe('saved');
    expect(second.storage.state).toBe('elsewhere');
  });
});
