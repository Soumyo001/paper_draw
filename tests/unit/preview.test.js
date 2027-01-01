import { expect, test } from 'vitest';
import draw from '../../draw/index.html?raw';
import landing from '../../index.html?raw';
import preview from '../../src/preview.html?raw';

test('links to both pages come with a picture', async () => {
  for (const page of [landing, draw]) expect(page.match(/<head>[^]*<!-- icon -->[^]*<!-- preview -->[^]*<!-- rescue -->[^]*<\/head>/)).not.toBeNull();
  const tags = new DOMParser().parseFromString(preview, 'text/html');
  const content = (name) => tags.querySelector(`[property="og:${name}"]`).content;
  // Relative addresses don't work there.
  const { origin, pathname } = new URL(content('image'));
  expect(origin).toBe('https://paper-draw.vercel.app');
  const picture = await createImageBitmap(await (await fetch(pathname)).blob());
  expect([picture.width, picture.height].map(String)).toEqual([content('image:width'), content('image:height')]);
});
