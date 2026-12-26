import { defineConfig } from 'vitepress';

const repo = 'https://github.com/yayitazale/dollhaus';
const base = process.env.DOCS_BASE ?? '/';

// The pages are the same files that are read on GitHub. .github/workflows/pages.yml publishes them with each release.
export default defineConfig({
  title: 'Dollhaus',
  description: 'Your home as a dollhouse in your browser: walk around it, refurnish it and compare, from files your AI assistant writes.',
  lang: 'en-GB',
  base,
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }]],
  cleanUrls: true,
  lastUpdated: true,
  ignoreDeadLinks: 'localhostLinks',
  outDir: '../site',
  // The same addresses for headings as GitHub, for a link between pages to work in both
  markdown: { anchor: { slugify: (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-') } },
  vite: {
    define: {
      __DOCS_VERSION__: JSON.stringify(process.env.DOCS_VERSION ?? 'dev'),
      __DOCS_ROOT__: JSON.stringify(process.env.DOCS_ROOT ?? '/'),
    },
  },
  themeConfig: {
    logo: { light: '/logo.svg', dark: '/logo-dark.svg' },
    nav: [
      { text: 'Guide', link: '/getting-started', activeMatch: '^/(getting-started|install|tailscale|your-home|look-around|redesign|designs|users)' },
      { text: 'Reference', link: '/house-format', activeMatch: '^/(house-format|catalogue|languages|ai-guide)' },
      // Opened as a page of its own: it is not part of VitePress
      { text: 'Demo', link: '/demo/index.html', target: '_blank' },
      { text: 'Changelog', link: `${repo}/releases` },
    ],
    sidebar: [
      {
        text: 'Start',
        items: [
          { text: 'Getting started', link: '/getting-started' },
          { text: 'Install', link: '/install' },
          { text: 'From outside, with Tailscale', link: '/tailscale' },
        ],
      },
      {
        text: 'Your home',
        items: [
          { text: 'From plan and photos', link: '/your-home' },
          { text: 'Guide for your AI', link: '/ai-guide' },
        ],
      },
      {
        text: 'Using it',
        items: [
          { text: 'Look around', link: '/look-around' },
          { text: 'Redesign', link: '/redesign' },
          { text: 'Save and compare', link: '/designs' },
          { text: 'Users and homes', link: '/users' },
        ],
      },
      {
        text: 'Reference',
        items: [
          { text: 'Files of a home', link: '/house-format' },
          { text: 'Your own catalogue', link: '/catalogue' },
          { text: 'Languages', link: '/languages' },
        ],
      },
      {
        text: 'Development',
        items: [
          { text: 'Contributing', link: `${repo}/blob/main/CONTRIBUTING.md` },
          { text: 'Releases', link: '/releases' },
          { text: 'Credits', link: '/credits' },
        ],
      },
    ],
    outline: { level: [2, 3], label: 'On this page' },
    socialLinks: [{ icon: 'github', link: repo }],
    editLink: { pattern: `${repo}/edit/main/docs/:path`, text: 'Edit this page on GitHub' },
    search: { provider: 'local' },
    footer: {
      message: `Released under the <a href="${repo}/blob/main/LICENSE">AGPL-3.0 License</a>.`,
      copyright: '© 2026 <a href="https://josebaegia.me/">Joseba Egia</a>',
    },
  },
});
