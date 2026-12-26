// Takes pictures to review a house, a style or a layout. HOUSE=name says which house:
// npm run views -- [--style id] [--layout id,id] [--views dollhouse,plan,living-room] (without it, those two and every room) [--output folder] [--space garage] (or another floor) [--hour 12:00] [--season spring]
// [--palette id] applies it on top of the style; [--variant file.json] opens a design exported from the web
// [--quality high] waits for the refined image, with contact and lamp shadows; it takes much longer. Without it, the light one
// Loose catalogue pieces, with their real size against the declared one: npm run views -- --pieces pouf,hills,my-pack/green-sofa
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'vite';
import { LIBRARIES, folderOf } from './folders.mjs';

const arg = (k, def) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? def : process.argv[i + 1];
};
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is needed: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}
const output = arg('output', '/tmp/views');
mkdirSync(output, { recursive: true });
const space = arg('space', 'home');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const house = folderOf();
const card = read(join(house, 'house.json')).spaces.find((s) => s.id === space);
if (!card) {
  console.error(`This house has no “${space}” space`);
  process.exit(1);
}
const views = arg('views')?.split(',') ?? ['dollhouse', 'plan', ...read(join(house, card.data)).rooms.map((r) => r.id)];
const [h, m] = arg('hour', '12:00').split(':').map(Number);
const requireId = (list, id, what) => {
  const x = list.findIndex((q) => q.id === id);
  if (x < 0) {
    console.error(`There is no ${what} “${id}”. There are: ${list.map((q) => q.id).join(', ')}`);
    process.exit(1);
  }
  return x;
};
const palette = arg('palette') === undefined ? -1 : requireId(read(LIBRARIES.map((l) => join(l, 'palettes.json')).find(existsSync)), arg('palette'), 'palette');
const variant = arg('variant');
const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const url = `${server.resolvedUrls.local[0]}?${new URLSearchParams({ space, style: arg('style', 'current'), layout: arg('layout', 'current') })}`;
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
let failure = false;
let pieces;
try {
  const p = await nav.newPage({ viewport: { width: 800, height: 600 } });
  p.on('pageerror', (e) => {
    failure = true;
    console.error(e.message);
  });
  await p.route(/fonts\.g/, (r) => r.abort());
  await p.goto(url);
  await p.waitForFunction(() => window.viewer?.list, null, { timeout: 60000 });
  if (arg('pieces')) {
    // What is in the catalogue and what is already in the house
    const catalog = await p.evaluate(async () => {
      const { FURNITURE_CATALOG, PICTURE_CATALOG } = await import('/src/variant.ts');
      return [...FURNITURE_CATALOG, ...PICTURE_CATALOG];
    });
    pieces = arg('pieces').split(',').map((id) => catalog[requireId(catalog, id, 'piece')]);
  }
  for (const m of pieces ?? []) {
    const { url, box } = await p.evaluate(async (q) => (await import('/src/thumbnails.ts')).portray(q, 4), m);
    const f = join(output, `piece-${m.id.replace('/', '-')}.jpg`);
    writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    const cm = (l) => l.map((n) => Math.round(n * 100)).join(' x ');
    const excess = box.some((n, i) => n > m.size[i] + 0.03);
    console.log(`${f}  declared ${cm(m.size)} cm, drawn ${cm(box)} cm${excess ? '  STICKS OUT: fine for leaves and cushions, not for the body of the furniture' : ''}`);
  }
  if (variant) await p.setInputFiles('input[type=file][accept*=json]', variant);
  if (palette >= 0) await p.evaluate((i) => document.querySelectorAll('#palettes button')[i].click(), palette);
  // Without bars or panels, so that only the house is seen
  await p.addStyleTag({ content: 'main > :not(canvas), main > :not(canvas) * { visibility: hidden !important; }' });
  await p.evaluate(([e, min, quality]) => {
    window.viewer.quality = quality;
    window.viewer.marginBox = { above: 0, below: 0 };
    document.querySelector(`[data-season="${e}"]`).click();
    const h = document.querySelector('#hour');
    h.value = min;
    h.dispatchEvent(new Event('input'));
  }, [arg('season', 'spring'), String(h * 60 + m), arg('quality', 'light')]);
  for (const v of pieces ? [] : views) {
    if (v === 'dollhouse' || v === 'plan') await p.evaluate((id) => document.getElementById(`view-${id}`).click(), v);
    // Houses with several floors: `whole`, and `apart` with some air between them
    else if (v === 'whole' || v === 'apart') {
      await p.evaluate((apart) => {
        window.viewer.separate(apart);
        document.querySelector('[data-space="whole"]').click();
      }, v === 'apart');
      await p.waitForTimeout(800);
    }
    else await p.evaluate((id) => window.enter(id), v);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await p.waitForFunction(() => !window.viewer.refining, null, { timeout: 300000 });
    const f = join(output, `${v}.png`);
    await p.screenshot({ path: f });
    console.log(f);
  }
} finally {
  await nav.close();
  await server.close();
}
process.exit(failure ? 1 : 0);
