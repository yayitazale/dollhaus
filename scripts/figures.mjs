// Takes again the pictures of the README and of the documentation, always of the example houses: npm run figures -- [names, such as plan or walk; without them, all]
// It is run before each release (docs/releases.md). Look at every picture before committing it. The animations need ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, createServer } from 'vite';
import { createApp } from '../server/server.mjs';
import { LIBRARY, LOCALES } from './folders.mjs';

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is needed: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}
const at = (path) => new URL(`../${path}`, import.meta.url).pathname;
const IMAGES = at('docs/images');
const JPG = { type: 'jpeg', quality: 88 };
const temporary = mkdtempSync(join(tmpdir(), 'figures-'));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });

/** The page of a house, with the light image so that it does not take long, at noon in spring */
async function open(house, { width, height, scale = 1 }) {
  process.env.HOUSE = house;
  const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' });
  await server.listen();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, locale: 'en-GB', colorScheme: 'light' });
  page.on('pageerror', (e) => {
    process.exitCode = 1;
    console.error(e.message);
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.viewer?.list, null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    window.viewer.quality = 'light';
    document.querySelector('[data-season="spring"]').click();
  });
  await hour(page, 13 * 60);
  return { page, close: () => Promise.all([page.close(), server.close()]) };
}
const hour = (page, minutes) =>
  page.evaluate((m) => {
    const h = document.querySelector('#hour');
    h.value = m;
    h.dispatchEvent(new Event('input'));
  }, String(minutes));
/** Waits until the camera has arrived and what was touched is no longer lit up */
const settle = async (page, ms = 2500) => {
  await page.mouse.move(1, 1);
  await page.waitForTimeout(ms);
};
const bare = (page) => page.addStyleTag({ content: 'main > :not(canvas), main > :not(canvas) * { visibility: hidden !important; }' });

/** One picture with the controls, at 1200 px wide */
const screen = (height, scale, prepare, file) => async (name) => {
  const { page, close } = await open('sample', { width: 1200, height, scale });
  await prepare(page);
  await settle(page);
  await page.screenshot({ ...JPG, path: file ?? join(IMAGES, `${name}.jpg`) });
  await close();
};
/** Two views without controls, side by side */
const pair = (house, views) => async (name) => {
  const { page, close } = await open(house, { width: 800, height: 600 });
  await bare(page);
  await page.evaluate(() => { window.viewer.marginBox = { above: 0, below: 0 }; });
  const shots = [];
  for (const view of views) {
    await page.evaluate(view);
    await settle(page);
    shots.push((await page.screenshot({ type: 'png' })).toString('base64'));
  }
  await close();
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 600 } });
  await sheet.setContent(`<body style="margin:0;display:flex">${shots.map((s) => `<img src="data:image/png;base64,${s}">`).join('')}`);
  await sheet.screenshot({ ...JPG, path: join(IMAGES, `${name}.jpg`) });
  await sheet.close();
};

/** An animation of 800 px, with a pointer that shows what is touched */
const film = (action) => async (name) => {
  const { page, close } = await open('sample', { width: 960, height: 600 });
  await page.evaluate(() => {
    const c = document.createElement('div');
    c.id = 'pointer';
    c.style.cssText = 'position:fixed;z-index:999;width:22px;height:22px;margin:-11px;border-radius:50%;background:#0b6e7855;border:2px solid #fff;box-shadow:0 0 0 1.5px #2a1a2e;pointer-events:none';
    document.body.append(c);
  });
  const frames = join(temporary, name);
  mkdirSync(frames);
  const list = [];
  let from = [480, 560];
  const point = (x, y) => page.evaluate(([x, y]) => Object.assign(document.querySelector('#pointer').style, { left: `${x}px`, top: `${y}px` }), [x, y]);
  const shot = async (ms) => {
    const f = join(frames, `${String(list.length).padStart(3, '0')}.png`);
    await page.screenshot({ path: f });
    list.push(`file '${f}'\nduration ${ms / 1000}`);
  };
  const wait = async (times, ms, every = ms) => {
    for (let i = 0; i < times; i++) {
      await page.waitForTimeout(every);
      await shot(ms);
    }
  };
  const tap = async (what, ms = 500) => {
    const target = page.locator(what).first();
    await target.scrollIntoViewIfNeeded();
    const b = await target.boundingBox();
    const to = [b.x + b.width / 2, b.y + b.height / 2];
    for (let i = 1; i <= 5; i++) {
      await point(...from.map((n, j) => n + ((to[j] - n) * i) / 5));
      await shot(60);
    }
    from = to;
    await page.mouse.click(...to);
    await page.waitForTimeout(250);
    await shot(ms);
  };
  await point(...from);
  await page.waitForTimeout(2500);
  await shot(900);
  await action({ page, tap, wait, shot, point });
  const order = join(temporary, `${name}.txt`);
  // The last one is repeated, or its duration does not count
  writeFileSync(order, `${list.join('\n')}\n${list.at(-1).split('\n')[0]}\n`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', order, '-vf', 'scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', '-fps_mode', 'vfr', join(IMAGES, `${name}.gif`)]);
  await close();
};

/** The administration, with invented people */
async function people(name) {
  const web = join(temporary, 'web');
  await build({ mode: 'image', logLevel: 'error', build: { outDir: web } });
  let code;
  const log = console.log;
  console.log = (text) => { code ??= /code: (\S+)/.exec(text)?.[1]; };
  const server = await createApp({ web, data: join(temporary, 'data'), houses: at('houses'), library: LIBRARY, locales: LOCALES, updates: { enabled: false } });
  console.log = log;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({ viewport: { width: 1200, height: 620 }, deviceScaleFactor: 1.5, locale: 'en-GB', colorScheme: 'light' });
  const post = async (path, data, cookie) => {
    const r = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: JSON.stringify(data) });
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
    return r;
  };
  const password = 'only-for-the-picture-1';
  const cookie = (await post('/api/set-up', { code, id: 'ana', name: 'Ana', password })).headers.get('set-cookie').split(';')[0];
  for (const [who, houses, comes] of [
    ['Lucy Hill', { sample: 'save', 'the-orchard': 'save' }, true],
    ['Nora', { sample: 'view' }, false],
    ['Sam', { sample: 'admin', 'red-cube': 'view' }, true],
    ['Tom', { 'steiner-house': 'save' }, true],
  ]) {
    const { token } = await (await post('/api/admin/invitations', { name: who, groups: [], houses }, cookie)).json();
    if (comes) await post('/api/link/use', { token, id: who.split(' ')[0].toLowerCase(), name: who, password });
  }
  const [key, value] = cookie.split('=');
  await context.addCookies([{ name: key, value, url }]);
  const page = await context.newPage();
  await page.goto(`${url}/admin#users`);
  await page.evaluate(() => document.fonts.ready);
  await settle(page, 800);
  await page.screenshot({ ...JPG, path: join(IMAGES, `${name}.jpg`) });
  await context.close();
  server.closeAllConnections();
  server.close();
}

const redesign = (tab, room = 'Living room') => async (page) => {
  await page.click('#redesign');
  await page.selectOption('#where', { label: room });
  await page.click('#go-where');
  await page.click(tab);
  // On a tall screen the list of rooms is open, and hides the room
  if ((await page.getAttribute('#open-rooms', 'aria-expanded')) === 'true') await page.click('#open-rooms');
};
const FIGURES = {
  dollhouse: screen(700, 2, async () => {}, at('docs/public/dollhouse.jpg')),
  plan: screen(720, 1.5, (page) => page.click('#view-plan')),
  materials: screen(860, 1.5, redesign('#t-materials')),
  'building-work': screen(720, 1.5, async (page) => {
    await page.click('#redesign');
    await page.click('#mode-works');
    await page.click('#building [value=yes]');
    await page.click('#plan-drawn');
    const at = (p) => page.evaluate((q) => { const c = window.viewer.canvas.getBoundingClientRect(); const [x, y] = window.viewer.onPlan(q); return [x + c.left, y + c.top]; }, p);
    await page.waitForTimeout(800);
    await page.mouse.click(...(await at([7.6, 4.15])));
  }),
  proposals: screen(720, 1.5, async (page) => {
    await redesign('#t-layout')(page);
    // The pictures of the cards are made one by one
    await page.waitForFunction(() => [...document.querySelectorAll('#variants .shot img')].every((x) => x.src && x.complete), null, { timeout: 120000 });
    // So that the groups of two rooms are seen, with their closer pictures
    await page.evaluate(() => document.querySelector('#variants section:nth-child(2)').scrollIntoView());
  }),
  compare: screen(720, 1.5, async (page) => {
    await page.click('[data-opens="p-more"]');
    await page.click('#menu-two');
    await page.selectOption('#compare-view', { label: 'Living room' });
    await page.selectOption('#compare-b', { label: 'Chaise longue by the window' });
    await page.waitForTimeout(6000);
  }),
  people,
  floors: pair('two-floors', ["document.querySelector('[data-space=whole]').click()", 'window.viewer.separate(true)']),
  attic: pair('attic', ["document.querySelector('[data-space=whole]').click()", "document.querySelector('[data-space=attic]').click(); window.enter('bedroom')"]),
  walk: film(async ({ tap, wait, shot }) => {
    await tap('#open-rooms');
    await tap('#rooms button:has-text("Living")');
    await wait(8, 130);
    await shot(700);
    await tap('#open-rooms');
    await tap('#rooms button[aria-label*="Bedroom"]', 150);
    await wait(26, 130, 220);
    await shot(1200);
  }),
  redesign: film(async ({ tap, wait, shot }) => {
    await tap('#redesign');
    await tap('#t-layout', 700);
    await tap('#variants .choose:has-text("Chaise longue by the window")', 300);
    await wait(4, 200, 300);
    await shot(900);
    await tap('#t-materials', 600);
    await tap('#surfaces button:has-text("Walls")', 600);
    await tap('#tones button:nth-child(4)', 300);
    await wait(2, 200, 300);
    await shot(800);
    await tap('#surfaces button:has-text("Floor")', 600);
    await tap('#materials button:nth-child(4)', 300);
    await wait(3, 200, 400);
    await shot(1500);
  }),
  light: film(async ({ page, tap, shot, point }) => {
    await tap('#open-light', 400);
    await tap('[data-season=summer]', 300);
    const b = await page.locator('#hour').boundingBox();
    for (let m = 9 * 60; m <= 22 * 60; m += 20) {
      await hour(page, m);
      await point(b.x + (b.width * m) / 1435, b.y + b.height / 2);
      await page.waitForTimeout(150);
      await shot(90);
    }
    await shot(1600);
  }),
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((n) => !Object.hasOwn(FIGURES, n));
try {
  if (unknown.length) throw new Error(`There is no figure “${unknown.join(', ')}”. There are: ${Object.keys(FIGURES).join(', ')}`);
  for (const name of wanted.length ? wanted : Object.keys(FIGURES)) {
    await FIGURES[name](name);
    console.log(name);
  }
} catch (e) {
  process.exitCode = 1;
  console.error(e.message);
} finally {
  await browser.close();
  rmSync(temporary, { recursive: true, force: true });
}
process.exit();
