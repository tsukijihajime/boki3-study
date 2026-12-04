<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import { ACCOUNTS } from '../../../src/lib/accounts'
import { gradeJournal, parseAmount } from '../../../src/lib/grade'
import { createProgress } from '../../../src/lib/progress'
import { loadQuestions } from '../../../src/lib/loadQuestions'
import type { JournalLine } from '../../../src/lib/schema'

type Row = { side: 'debit' | 'credit'; account: string; amount: string }

const all = loadQuestions()
const hasPrivate = all.private.length > 0

const { theme } = useData()
const chapterTitles = computed<Record<string, string>>(() => {
  const list = (theme.value.chapters ?? []) as { chapter: string; title: string }[]
  return Object.fromEntries(list.map((c) => [c.chapter, c.title]))
})

const setChoice = ref<'public' | 'private'>('public')
const chapter = ref('')
const index = ref(0)
const rows = ref<Row[]>([])
const inputError = ref('')
const result = ref<{ correct: boolean } | null>(null)

const progresses = {
  public: createProgress(null, 'public'),
  private: createProgress(null, 'private'),
}
let progress = progresses.public

// SSR 中は localStorage に触れない。マウント後に進捗ストアを作る。
function makeStore() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}
onMounted(() => {
  const store = makeStore()
  progresses.public = createProgress(store, 'public')
  progresses.private = createProgress(store, 'private')
  progress = progresses[setChoice.value]
})

const pool = computed(() => all[setChoice.value])
const chapters = computed(() => [...new Set(pool.value.map((q) => q.chapter))])
const filtered = computed(() =>
  chapter.value ? pool.value.filter((q) => q.chapter === chapter.value) : pool.value,
)
const question = computed(() => filtered.value[index.value])

function resetRows() {
  rows.value = [
    { side: 'debit', account: '', amount: '' },
    { side: 'credit', account: '', amount: '' },
  ]
  inputError.value = ''
  result.value = null
}

watch([setChoice, chapter], () => {
  if (chapter.value && !chapters.value.includes(chapter.value)) chapter.value = ''
  progress = progresses[setChoice.value]
  index.value = 0
  resetRows()
})
resetRows()

function addRow() {
  rows.value.push({ side: 'debit', account: '', amount: '' })
}
function removeRow(i: number) {
  if (rows.value.length > 1) rows.value.splice(i, 1)
}

function submit() {
  const q = question.value
  if (!q || result.value) return
  const input: JournalLine[] = []
  for (const r of rows.value) {
    if (!r.account && !r.amount.trim()) continue // 空行は無視
    const amount = parseAmount(r.amount)
    if (!r.account || amount === null) {
      inputError.value = '科目を選び、金額は 1 以上の整数で入力してください（例: 50000）。'
      return
    }
    input.push({ side: r.side, account: r.account, amount })
  }
  if (input.length === 0) {
    inputError.value = '仕訳を入力してください。'
    return
  }
  inputError.value = ''
  const res = gradeJournal(q.answer, input)
  result.value = res
  progress.record(q.id, q.chapter, res.correct)
}

function next() {
  index.value = filtered.value.length > 0 ? (index.value + 1) % filtered.value.length : 0
  resetRows()
}

const sideLabel = (s: 'debit' | 'credit') => (s === 'debit' ? '借方' : '貸方')
</script>

<template>
  <div class="drill">
    <div class="filters">
      <label v-if="hasPrivate">
        問題セット
        <select v-model="setChoice">
          <option value="public">公開</option>
          <option value="private">手元専用</option>
        </select>
      </label>
      <label>
        章
        <select v-model="chapter">
          <option value="">すべて</option>
          <option v-for="c in chapters" :key="c" :value="c">{{ chapterTitles[c] ?? c }}</option>
        </select>
      </label>
    </div>

    <p v-if="!question" class="empty">この条件に合う問題はまだありません。章や問題セットを変えてみてください。</p>

    <template v-else>
      <p class="count">{{ index + 1 }} / {{ filtered.length }}</p>
      <div class="qtext">
        <span v-if="!question.reviewed" class="badge">未確認</span>
        {{ question.text }}
      </div>

      <div v-for="(r, i) in rows" :key="i" class="row">
        <select v-model="r.side" :aria-label="`${i + 1} 行目の借方・貸方`" :disabled="!!result">
          <option value="debit">借方</option>
          <option value="credit">貸方</option>
        </select>
        <select v-model="r.account" :aria-label="`${i + 1} 行目の科目`" :disabled="!!result">
          <option value="" disabled>科目を選択</option>
          <option v-for="a in ACCOUNTS" :key="a" :value="a">{{ a }}</option>
        </select>
        <input
          v-model="r.amount"
          type="text"
          inputmode="numeric"
          placeholder="金額"
          :aria-label="`${i + 1} 行目の金額`"
          :disabled="!!result"
        />
        <button type="button" :disabled="!!result || rows.length <= 1" aria-label="この行を削除" @click="removeRow(i)">
          削除
        </button>
      </div>

      <div class="actions">
        <button type="button" :disabled="!!result" @click="addRow">行を追加</button>
        <button type="button" class="primary" :disabled="!!result" @click="submit">採点</button>
      </div>

      <p v-if="inputError" class="error" role="alert">{{ inputError }}</p>

      <div v-if="result" class="result" :class="result.correct ? 'ok' : 'ng'" role="status">
        <p class="verdict">{{ result.correct ? '正解' : '不正解' }}</p>
        <template v-if="!result.correct">
          <p>正しい仕訳:</p>
          <ul>
            <li v-for="(l, i) in question.answer" :key="i">
              {{ sideLabel(l.side) }} {{ l.account }} {{ l.amount.toLocaleString('ja-JP') }}
            </li>
          </ul>
        </template>
        <p>{{ question.explanation }}</p>
        <button type="button" class="primary" @click="next">次の問題</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.drill { max-width: 640px; }
.filters { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
.filters label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
select, input, button {
  min-height: 44px;
  box-sizing: border-box;
  font-size: 16px;
  padding: 0 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
}
button { cursor: pointer; background: var(--vp-c-bg-soft); }
button:disabled { opacity: 0.5; cursor: not-allowed; }
button.primary { background: var(--vp-c-brand-3); color: #fff; border-color: transparent; padding: 0 20px; }
.count { color: var(--vp-c-text-2); font-size: 14px; margin: 0 0 4px; }
.qtext { font-size: 18px; line-height: 1.6; margin-bottom: 16px; }
.badge {
  display: inline-block; font-size: 12px; padding: 2px 8px; margin-right: 6px;
  border-radius: 10px; background: var(--vp-c-warning-soft); color: var(--vp-c-warning-1);
}
.row { display: grid; grid-template-columns: 5.5em 1fr; gap: 8px; margin-bottom: 12px; }
.row input { min-width: 0; }
.row button { grid-column: 2; justify-self: end; }
@media (min-width: 640px) {
  .row { grid-template-columns: 5.5em 1fr 8em auto; }
  .row button { grid-column: auto; }
}
.actions { display: flex; gap: 8px; margin: 8px 0 16px; }
.error { color: var(--vp-c-danger-1); }
.result { padding: 12px 16px; border-radius: 8px; border-left: 4px solid; }
.result.ok { background: var(--vp-c-tip-soft); border-color: var(--vp-c-tip-1); }
.result.ng { background: var(--vp-c-danger-soft); border-color: var(--vp-c-danger-1); }
.verdict { font-weight: 700; font-size: 18px; margin: 0 0 8px; }
.empty { color: var(--vp-c-text-2); }
</style>
