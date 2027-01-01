<script setup lang="ts">
import { useData, withBase } from 'vitepress';
import { computed } from 'vue';
import { dayOf } from './days';
import { data as news } from './news.data';

// What goes over and under each entry of the news. `foot` says which of the two.
defineProps<{ foot?: boolean }>();
const { frontmatter } = useData();
const at = computed(() => news.findIndex((n) => n.version === frontmatter.value.version));
const entry = computed(() => news[at.value]);
</script>

<template>
  <template v-if="entry">
    <div v-if="foot" class="news-foot">
      <p><a :href="`https://github.com/yayitazale/dollhaus/releases/tag/v${entry.version}`" target="_blank" rel="noreferrer">The whole list of changes of {{ entry.version }}</a></p>
      <p v-if="news[at + 1]">Before this: <a :href="withBase(news[at + 1].url)">{{ news[at + 1].title }}</a> ({{ news[at + 1].version }})</p>
      <p v-if="at > 0">After this: <a :href="withBase(news[at - 1].url)">{{ news[at - 1].title }}</a> ({{ news[at - 1].version }})</p>
    </div>
    <p v-else class="news-head"><a :href="withBase('/news/')">What's new</a> · {{ entry.version }} · <time :datetime="entry.date">{{ dayOf(entry.date) }}</time></p>
  </template>
</template>

<style scoped>
.news-head { margin: 0 0 12px; font-size: 15px; color: var(--vp-c-text-2); }
.news-foot { margin-top: 40px; padding-top: 16px; border-top: 1.5px solid var(--edge); }
.news-foot p { margin: 0 0 8px; }
a { color: var(--vp-c-brand-1); font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
</style>
