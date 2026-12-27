import { readFileSync } from 'node:fs';
import { type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';
import { LIBRARIES, LOCALES, folderOf } from './scripts/folders.mjs';
import { withData, readData, readLocales } from './server/house.mjs';

/** The icon of the tab goes inside the page, as everything else. The server has its own. */
const icon = `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(readFileSync(new URL('./server/icons/favicon.svg', import.meta.url), 'utf8'))}">`;

/** Puts in the web the data of the house HOUSE names, and only that. In the demo, nothing can be saved. */
const houseDataPlugin = (demo: boolean): Plugin => ({
  name: 'house-data',
  transformIndexHtml: { order: 'post', handler: async (html) => withData(html.replace('</head>', `${icon}\n</head>`), { ...(await readData({ house: folderOf(), libraries: LIBRARIES })), locales: await readLocales([LOCALES]), ...(demo && { demo }) }) },
  handleHotUpdate({ file, server }) {
    if ([...LIBRARIES, LOCALES].some((f) => file.startsWith(`${f}/`))) server.ws.send({ type: 'full-reload' });
  },
});

/** The program goes at the end of the page, not in its head: that way the loading screen is seen while it arrives */
const programLastPlugin = (): Plugin => ({
  name: 'program-last',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') return;
      const html = String(page.source);
      const from = html.indexOf('<script type="module"');
      const to = html.indexOf('</script>', from) + '</script>'.length;
      const rest = html.slice(0, from) + html.slice(to);
      const end = rest.lastIndexOf('</body>');
      page.source = `${rest.slice(0, end)}${html.slice(from, to)}\n${rest.slice(end)}`;
    },
  },
});

// All in a single HTML: it can be opened, sent or served with nothing else. With `--mode image` it has no data: the server adds it. With `--mode demo` everything can be changed and nothing saved.
export default defineConfig(({ mode }) => ({
  plugins: [mode !== 'image' && houseDataPlugin(mode === 'demo'), viteSingleFile(), programLastPlugin()],
  build: { chunkSizeWarningLimit: 2000 },
  test: { setupFiles: 'tests/setup.ts' },
}));
