import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Puts what both pages share into them, so they can't drift apart. */
const sharedParts = {
  name: 'shared-parts',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/<!-- (icon|intro|preview|rescue) -->/g, (_, name) => readFileSync(`src/${name}.html`, 'utf8').trim()),
  },
};

export default defineConfig({
  // Unknown addresses are errors, not another way to the landing page.
  appType: 'mpa',
  plugins: [sharedParts],
  build: {
    rolldownOptions: { input: ['index.html', 'draw/index.html'] },
  },
});
