import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Puts the title and tagline into both pages, so they can't drift apart. */
const sharedIntro = {
  name: 'shared-intro',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace('<!-- intro -->', readFileSync('src/intro.html', 'utf8')),
  },
};

export default defineConfig({
  // Unknown addresses are errors, not another way to the landing page.
  appType: 'mpa',
  plugins: [sharedIntro],
  build: {
    rolldownOptions: { input: ['index.html', 'draw/index.html'] },
  },
});
