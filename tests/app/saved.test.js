import { expect, test } from 'vitest';
import { $, app, startApp } from './start.js';

/** Saves a desk as the version did that first had rubbings, before there were people's own pictures. */
function saveDesk(strokes) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('paper-draw', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('layers');
      request.result.createObjectStore('desk');
    };
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction(['desk', 'layers'], 'readwrite');
      transaction.objectStore('layers').put({ name: 'Rubbing', strokes }, 1);
      transaction.objectStore('desk').put({ order: [1], active: 0, created: 1 }, 'desk');
      transaction.oncomplete = () => resolve(database.close());
      transaction.onerror = reject;
    };
  });
}

test('a desk with a large drawing says how far it is, and then opens', async () => {
  const marks = 4000;
  const data = new Float64Array(marks * 7);
  for (let i = 0; i < marks; i++) data.set([0.4 + (i % 50) / 500, 0.5, 0.402 + (i % 50) / 500, 0.5, 9, 0, 0.01], i * 7);
  const said = [];
  const observer = new MutationObserver(() => said.push($('#curtain')?.textContent));
  observer.observe(document.body, { childList: true, subtree: true });
  await startApp({ prepare: () => saveDesk([{ tool: 'pencil:coin,1024,717', data }]) });
  observer.disconnect();

  expect(said).toContain('Unpacking your drawings… 38%');
  expect($('#curtain').classList).toContain('open');
  expect(app.LayerStack.active.name).toBe('Rubbing');
  expect(app.LayerStack.active.strokes[0].marks).toHaveLength(marks);
});
