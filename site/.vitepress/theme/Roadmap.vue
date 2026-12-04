<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { createProgress } from '../../../src/lib/progress'
import { loadQuestions } from '../../../src/lib/loadQuestions'
import { summarizeSteps } from '../../../src/lib/summary'

const questions = loadQuestions().public
const { theme } = useData()
const chapters = computed(() => (theme.value.chapters ?? []) as { chapter: string; title: string; step: number; link: string }[])

// SSR 中は localStorage に触れない。マウント後に進捗を読む。
const progress = ref(createProgress(null, 'public'))
onMounted(() => {
  let store: Storage | null = null
  try {
    store = window.localStorage
  } catch {
    store = null
  }
  progress.value = createProgress(store, 'public')
})

const steps = computed(() => summarizeSteps(chapters.value, questions, (ids) => progress.value.solvedCount(ids)))
</script>

<template>
  <div class="roadmap">
    <section v-for="s in steps" :key="s.step" class="step">
      <h3>ステップ{{ s.step }} {{ s.title }}</h3>
      <p class="meta">{{ s.chapterCount }} 章 ／ 完了率 {{ s.percent }}%（{{ s.solved }} / {{ s.total }} 問）</p>
      <div
        class="bar"
        role="progressbar"
        :aria-label="`ステップ${s.step}の完了率`"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="s.percent"
      >
        <div class="fill" :style="{ width: s.percent + '%' }" />
      </div>
      <ul v-if="s.chapters.length">
        <li v-for="c in s.chapters" :key="c.chapter"><a :href="withBase(c.link)">{{ c.title }}</a></li>
      </ul>
      <p v-else class="empty">準備中</p>
    </section>
  </div>
</template>

<style scoped>
.step { margin: 16px 0; padding: 12px 16px; border: 1px solid var(--vp-c-divider); border-radius: 8px; }
.step h3 { margin: 0 0 4px; font-size: 18px; }
.meta { margin: 0 0 8px; color: var(--vp-c-text-2); font-size: 14px; }
.bar { height: 10px; background: var(--vp-c-bg-soft); border-radius: 5px; overflow: hidden; }
.fill { height: 100%; background: var(--vp-c-brand-3); }
ul { margin: 8px 0 0; padding-left: 20px; }
.empty { margin: 8px 0 0; color: var(--vp-c-text-3); }
</style>
