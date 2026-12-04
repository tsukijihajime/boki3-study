<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { createProgress } from '../../../src/lib/progress'
import { loadQuestions } from '../../../src/lib/loadQuestions'
import { summarizeChapters, wrongQuestions } from '../../../src/lib/summary'

const all = loadQuestions()
const { theme } = useData()
const chapters = computed(() => (theme.value.chapters ?? []) as { chapter: string; title: string; step: number; link: string }[])

const progresses = ref({
  public: createProgress(null, 'public'),
  private: createProgress(null, 'private'),
})
// SSR 中は localStorage に触れない。マウント後に進捗を読む。
onMounted(() => {
  let store: Storage | null = null
  try {
    store = window.localStorage
  } catch {
    store = null
  }
  progresses.value = { public: createProgress(store, 'public'), private: createProgress(store, 'private') }
})

const sections = computed(() => {
  const defs = [{ key: 'public' as const, label: '公開' }]
  if (all.private.length > 0) defs.push({ key: 'private' as const, label: '手元専用' })
  return defs.map((d) => {
    const qs = all[d.key]
    const p = progresses.value[d.key]
    return {
      ...d,
      rows: summarizeChapters(chapters.value, qs, (c) => p.chapterStats(c)),
      wrong: wrongQuestions(p.wrongQuestionIds(), qs, chapters.value),
    }
  })
})
</script>

<template>
  <div class="board">
    <section v-for="s in sections" :key="s.key">
      <h2>{{ s.label }}</h2>
      <p v-if="s.rows.length === 0" class="empty">まだ章がありません。</p>
      <table v-else>
        <thead>
          <tr><th>章</th><th>解答済み問題数</th><th>正答率</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in s.rows" :key="r.chapter">
            <td>{{ r.title }}</td>
            <td v-if="r.total === 0" colspan="2" class="empty">問題なし（解説のみ）</td>
            <template v-else>
              <td>{{ r.attempted }} / {{ r.total }}</td>
              <td>{{ r.attempted === 0 ? '-' : r.ratePercent + '%' }}</td>
            </template>
          </tr>
        </tbody>
      </table>

      <h3>間違えた問題</h3>
      <p v-if="s.wrong.length === 0" class="empty">間違えた問題はありません。</p>
      <ul v-else>
        <li v-for="w in s.wrong" :key="w.id">
          <span class="ch">{{ w.chapterTitle }}</span> {{ w.text }}
          <a :href="withBase('/drill')">この問題を解く</a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.empty { color: var(--vp-c-text-3); }
.ch { color: var(--vp-c-text-2); font-size: 14px; margin-right: 6px; }
li { margin: 8px 0; }
</style>
