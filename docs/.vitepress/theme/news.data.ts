import { createContentLoader } from 'vitepress';

export interface NewsEntry {
  title: string;
  description: string;
  version: string;
  /** As it is written, such as 2027-01-31 */
  date: string;
  url: string;
}
declare const data: NewsEntry[];
export { data };

const figures = (version: string) => version.split('.').map(Number);
/** The newest first. The list, the links at the foot of each entry and the feed of config.ts come from here. */
export default createContentLoader('news/*.md', {
  transform: (pages): NewsEntry[] =>
    pages
      .filter((p) => p.frontmatter.version)
      .map(({ url, frontmatter: { title, description, version, date } }) => ({ title, description, version, date: new Date(date).toISOString().slice(0, 10), url }))
      .sort((a, b) => {
        const [x, y] = [figures(a.version), figures(b.version)];
        const i = x.findIndex((n, k) => n !== y[k]);
        return i < 0 ? 0 : y[i] - x[i];
      }),
});
