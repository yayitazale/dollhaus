<script setup lang="ts">
import { useData, withBase } from 'vitepress';
import { onMounted, onUnmounted, watch } from 'vue';
import { VPButton, VPImage } from 'vitepress/theme';

// The front page. What it says is in the front matter of index.md, with the same fields as the home page of VitePress.
const { frontmatter: page, isDark } = useData();

// It is always light, whatever the visitor has chosen for the rest: the choice is kept, and comes back in the other pages.
// The script in `head`, in index.md, does the same before the first paint.
const dark = (on: boolean) => document.documentElement.classList.toggle('dark', on);
onMounted(() => dark(false));
watch(isDark, () => dark(false), { flush: 'post' });
onUnmounted(() => dark(isDark.value));
</script>

<template>
  <div class="front">
    <header>
      <div class="words">
        <h1>{{ page.hero.text.replace(', ', ',\n') }}</h1>
        <p>{{ page.hero.tagline }}</p>
        <div class="actions">
          <VPButton v-for="a in page.hero.actions" :key="a.link" size="medium" :theme="a.theme" :text="a.text" :href="a.link" :target="a.target" />
        </div>
      </div>
      <div class="emblem"><VPImage :image="page.hero.image" /></div>
    </header>

    <!-- The pieces of the logo, one per square -->
    <svg class="band" viewBox="0 0 120 20" aria-hidden="true">
      <path class="teal" d="M0 0h20v20A20 20 0 0 1 0 0Z" />
      <path class="mustard" d="M20 0h20v20H20z" />
      <circle class="ink" cx="30" cy="10" r="6" />
      <path class="red" d="M40 20A20 20 0 0 1 60 0v20Z" />
      <path class="ink" d="M60 0h20v4H60zM60 8h20v4H60zM60 16h20v4H60z" />
      <path class="plum" d="M80 0a20 20 0 0 1 20 20H80Z" />
      <path class="teal" d="M100 0h20v20h-20z" />
      <path class="mustard" d="M100 0h20l-20 20Z" />
    </svg>

    <nav class="blocks" aria-label="What it does">
      <a v-for="f in page.features" :key="f.title" :href="withBase(f.link)">
        <h2>{{ f.title }}</h2>
        <p>{{ f.details }}</p>
      </a>
    </nav>

    <main class="vp-doc"><Content /></main>
  </div>
</template>

<style scoped>
.front { --peach: #f0cfa4; --cream: #fff8ec; --line: 1.5px solid var(--edge); color: var(--ink); }

header { display: grid; grid-template-columns: 1.25fr 1fr; min-height: 440px; border-bottom: var(--line); }
.words { padding: 56px 48px 56px max(32px, calc((100vw - 1440px) / 2 + 32px)); align-self: center; }
h1 { font-size: clamp(44px, 6vw, 84px); line-height: 0.98; letter-spacing: -0.025em; font-weight: 600; text-transform: lowercase; white-space: pre-line; }
.words p { max-width: 31em; margin: 24px 0 30px; font-size: 20px; line-height: 1.45; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; }
.emblem { display: grid; place-items: center; padding: 32px; background: var(--peach); border-left: var(--line); }
.emblem :deep(img) { width: min(300px, 70%); }

.band { display: block; width: 100%; background: var(--peach); }
.teal { fill: #0b6e78; }
.mustard { fill: #f7a823; }
.red { fill: #e8492e; }
.plum { fill: #7a2a5c; }
.ink { fill: #2a1a2e; }

.blocks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5px; background: var(--edge); border-block: var(--line); }
.blocks a { padding: 28px 32px 32px; background: var(--cream); color: var(--ink); transition: box-shadow 0.15s; }
.blocks a:is(:hover, :focus-visible) { box-shadow: inset 0 -8px 0 currentColor; }
.blocks h2 { font-size: 27px; line-height: 1.2; font-weight: 600; letter-spacing: -0.01em; text-transform: lowercase; }
.blocks p { margin-top: 6px; font-size: 17px; line-height: 1.45; }
.blocks a:nth-child(1) { background: #f7a823; color: #2a1a2e; }
.blocks a:nth-child(3) { background: #0b6e78; color: #fff; }
.blocks a:nth-child(4) { background: var(--peach); }
.blocks a:nth-child(5) { background: #7a2a5c; color: #fff; }

main { max-width: 1010px; margin: 0 auto; padding: 56px 24px 40px; }
main :deep(p > img) { width: 100%; }

@media (max-width: 860px) {
  header { grid-template-columns: 1fr; }
  .words { padding: 40px 24px; }
  .words p { font-size: 18px; }
  .emblem { min-height: 230px; border-left: 0; border-top: var(--line); }
  .emblem :deep(img) { width: 180px; }
  .blocks { grid-template-columns: 1fr; }
  .blocks a { padding: 22px 24px 26px; }
}
</style>
