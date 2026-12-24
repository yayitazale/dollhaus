// Makes the files of the logo from the one in server/i18n.mjs: npm run icons. It needs Playwright, as `npm run views`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { LOGO } from '../server/i18n.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [DARK, LIGHT] = ['#2a1a2e', '#f7f5f0'];
const inside = LOGO.replace(/^<svg[^>]*>|<\/svg>$/g, '');
const svg = (color, head = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${head}<g color="${color}">${inside}</g></svg>\n`;

const icons = new URL('../server/icons/', import.meta.url);
const website = new URL('../docs/public/', import.meta.url);
mkdirSync(icons, { recursive: true });
writeFileSync(new URL('favicon.svg', icons), svg(DARK, `<style>@media(prefers-color-scheme:dark){g{color:${LIGHT}}}</style>`));
writeFileSync(new URL('favicon.svg', website), svg(DARK, `<style>@media(prefers-color-scheme:dark){g{color:${LIGHT}}}</style>`));
writeFileSync(new URL('logo.svg', website), svg(DARK));
writeFileSync(new URL('logo-dark.svg', website), svg(LIGHT));

const browser = await chromium.launch();
const page = await browser.newPage();
// The maskable one leaves more margin, because each phone cuts it into its own shape
for (const [name, size, part] of [['icon-180', 180, 0.78], ['icon-192', 192, 0.78], ['icon-512', 512, 0.78], ['icon-maskable-512', 512, 0.62]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;display:grid;place-items:center;height:100vh;background:${LIGHT}"><div style="width:${part * 100}%">${svg(DARK)}</div>`);
  await page.screenshot({ path: new URL(`${name}.png`, icons).pathname });
}
await browser.close();
