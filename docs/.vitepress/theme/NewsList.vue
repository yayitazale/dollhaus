<script setup lang="ts">
import { withBase } from 'vitepress';
import { dayOf } from './days';
import { data as news } from './news.data';
</script>

<template>
  <ul class="news-list">
    <li v-for="n in news" :key="n.version">
      <p class="when"><strong>{{ n.version }}</strong> <time :datetime="n.date">{{ dayOf(n.date) }}</time></p>
      <h2><a :href="withBase(n.url)">{{ n.title }}</a></h2>
      <p>{{ n.description }}</p>
    </li>
  </ul>
</template>

<style scoped>
.news-list { list-style: none; margin: 32px 0 0; padding: 0; }
.news-list li { margin: 0; padding: 24px 0; border-top: 1.5px solid var(--edge); }
.news-list h2 { margin: 6px 0 8px; padding: 0; border: 0; font-size: 26px; line-height: 1.2; }
.news-list h2 a { color: var(--vp-c-text-1); text-decoration: none; }
.news-list h2 a:hover { color: var(--vp-c-brand-1); text-decoration: underline; }
.news-list p { margin: 0; }
.when { display: flex; gap: 12px; align-items: center; font-size: 15px; color: var(--vp-c-text-2); }
.when strong { padding: 1px 10px; color: #2a1a2e; background: var(--pick); border: 1.5px solid var(--edge); border-radius: 6px; font-weight: 600; }
</style>
