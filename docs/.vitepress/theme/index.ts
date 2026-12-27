import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import ImageZoom from './ImageZoom.vue';
import Landing from './Landing.vue';
import OldVersionBanner from './OldVersionBanner.vue';
import VersionSwitcher from './VersionSwitcher.vue';
import './colors.css';

export default {
  extends: DefaultTheme,
  // `layout: landing` in index.md
  enhanceApp: ({ app }) => app.component('landing', Landing),
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      'layout-top': () => h(OldVersionBanner),
      'nav-bar-content-after': () => h(VersionSwitcher),
      'nav-screen-content-after': () => h(VersionSwitcher),
      'layout-bottom': () => h(ImageZoom),
    }),
};
