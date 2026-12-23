/** File delivery: on claude.ai the page itself does it, asking for confirmation; elsewhere, the browser. */
interface Downloads { save(a: { filename: string; data: Blob }): Promise<unknown> }

/** Returns false if the person said no or the page cannot save files */
export async function deliver(filename: string, data: Blob): Promise<boolean> {
  const claude = (window as { claude?: { use(n: string): Promise<unknown> } }).claude;
  if (claude) {
    try {
      const d = (await claude.use('downloads')) as Downloads | null;
      if (!d) return false;
      await d.save({ filename, data });
      return true;
    } catch (err) {
      console.warn(err);
      return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return true;
}

/** File name from any text */
export const forFile = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'house';
