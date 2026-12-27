import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataOf = async (mode) => {
  const { output } = await build({ root, mode, logLevel: 'silent', build: { write: false } });
  return JSON.parse(output.find((f) => f.fileName === 'index.html').source.match(/id="data">([^<]*)</)[1]);
};

describe('the page on its own', () => {
  it('is a demo, where nothing is saved, only when asked for', async () => {
    expect((await dataOf('demo')).demo).toBe(true);
    expect(await dataOf('production')).not.toHaveProperty('demo');
  }, 60_000);
});
