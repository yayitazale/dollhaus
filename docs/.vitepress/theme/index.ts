import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import ImageZoom from './ImageZoom.vue';
import Landing from './Landing.vue';
import NewsEdge from './NewsEdge.vue';
import NewsList from './NewsList.vue';
import OldVersionBanner from './OldVersionBanner.vue';
import VersionSwitcher from './VersionSwitcher.vue';
import './colors.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    // `layout: landing` in index.md
    app.component('landing', Landing);
    app.component('NewsList', NewsList);
    // VitePress has just put the dark mode of the visitor: without this it is seen until the page is ready
    if (!import.meta.env.SSR && document.querySelector('.Layout.landing')) document.documentElement.classList.remove('dark');
  },
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      'layout-top': () => h(OldVersionBanner),
      'nav-bar-content-after': () => h(VersionSwitcher),
      'nav-screen-content-after': () => h(VersionSwitcher),
      'doc-before': () => h(NewsEdge),
      'doc-after': () => h(NewsEdge, { foot: true }),
      'layout-bottom': () => h(ImageZoom),
    }),
};
