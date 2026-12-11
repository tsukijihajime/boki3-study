<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { parseAmount } from '../../../src/lib/grade'
import { loadMockSets } from '../../../src/lib/loadQuestions'
import { createMockProgress } from '../../../src/lib/mockProgress'
import { MOCK_KEYS, POINTS_PER_ITEM, gradeMockItem, rowsFor, scoreMock } from '../../../src/lib/mock'
import type { MockItem, MockSet } from '../../../src/lib/mock'

type Side = 'debit' | 'credit'
type Row = { key: string; amount: string }
type ItemAnswer = { debit: Row[]; credit: Row[] }
type ItemResult = { correct: boolean; invalid: boolean; no: number }

// 本番ビルドでは空配列（手元専用データは dev でのみ読み込まれる）
const sets: MockSet[] = loadMockSets()

const progress = ref(createMockProgress(null))
// SSR 中は localStorage に触れない。マウント後に進捗ストアを作る。
onMounted(() => {
  try {
    progress.value = createMockProgress(typeof window !== 'undefined' ? window.localStorage : null)
  } catch {
    progress.value = createMockProgress(null)
  }
  stamp.value++
})
// 進捗は非リアクティブなので、再描画用のカウンタを持つ
const stamp = ref(0)

const selectedId = ref('')
const current = computed(() => sets.find((s) => s.id === selectedId.value) ?? null)

const answers = ref<ItemAnswer[]>([])
const results = ref<ItemResult[] | null>(null)
const score = computed(() => (results.value ? scoreMock(results.value.map((r) => r.correct)) : null))

function blankAnswers(set: MockSet): ItemAnswer[] {
  // 行数は正解の行数に合わせて問ごとに決める（最低 3 行）
  return set.items.map((item) => {
    const n = rowsFor(item)
    return {
      debit: Array.from({ length: n.debit }, () => ({ key: '', amount: '' })),
      credit: Array.from({ length: n.credit }, () => ({ key: '', amount: '' })),
    }
  })
}

function start(id: string) {
  const set = sets.find((s) => s.id === id)
  if (!set) return
  selectedId.value = id
  answers.value = reactive(blankAnswers(set)) as ItemAnswer[]
  results.value = null
}

function backToList() {
  selectedId.value = ''
  answers.value = []
  results.value = null
}

function retry() {
  if (current.value) start(current.value.id)
  window.scrollTo?.({ top: 0 })
}

function submit() {
  const set = current.value
  if (!set || results.value) return
  const out: ItemResult[] = set.items.map((item, i) => {
    const input: { side: Side; key: string; amount: number }[] = []
    let invalid = false
    for (const side of ['debit', 'credit'] as const) {
      for (const r of answers.value[i][side]) {
        if (!r.key && !r.amount.trim()) continue // 空行は無視
        const amount = parseAmount(r.amount)
        if (!r.key || amount === null) {
          invalid = true // 記号のみ・金額のみ・不正な金額は不正解扱い
          continue
        }
        input.push({ side, key: r.key, amount })
      }
    }
    const correct = invalid ? false : gradeMockItem(item, input).correct
    return { correct, invalid, no: item.no }
  })
  results.value = out
  const s = scoreMock(out.map((r) => r.correct))
  progress.value.record(set.id, s.correct, s.points)
  stamp.value++
  window.scrollTo?.({ top: 0 })
}

const sideLabel = (s: Side) => (s === 'debit' ? '借方' : '貸方')
const accountOf = (item: MockItem, key: string) => item.choices.find((c) => c.key === key)?.account ?? ''
const keyOf = (item: MockItem, account: string) => item.choices.find((c) => c.account === account)?.key ?? ''
const fmt = (n: number) => n.toLocaleString('ja-JP')

function describeInput(i: number, item: MockItem): string[] {
  const lines: string[] = []
  for (const side of ['debit', 'credit'] as const) {
    for (const r of answers.value[i][side]) {
      if (!r.key && !r.amount.trim()) continue
      const acc = r.key ? `${r.key}（${accountOf(item, r.key)}）` : '(記号未選択)'
      const amt = r.amount.trim() ? r.amount.trim() : '(金額なし)'
      lines.push(`${sideLabel(side)} ${acc} ${amt}`)
    }
  }
  return lines
}

function best(id: string) {
  void stamp.value
  return progress.value.get(id)
}
</script>

<template>
  <div class="mock">
    <p v-if="sets.length === 0" class="empty">
      手元専用の模擬試験データがありません。<code>data/questions/private/mock/</code> に置いてください（README 参照）
    </p>

    <template v-else>
      <div class="notes" role="note">
        <p>配点は PDF に記載がないため、1問3点・45点満点は目安です。</p>
      </div>

      <!-- 回の選択 -->
      <template v-if="!current">
        <h2>回を選ぶ</h2>
        <ul class="sets">
          <li v-for="s in sets" :key="s.id">
            <button type="button" class="set-btn" @click="start(s.id)">
              <span class="set-title">{{ s.title }}</span>
              <span v-if="!s.reviewed" class="badge">未確認</span>
              <span class="set-meta">
                <template v-if="best(s.id)">
                  最高点 {{ best(s.id)!.best }}点 / 受験 {{ best(s.id)!.attempts }}回
                </template>
                <template v-else>未受験</template>
              </span>
            </button>
          </li>
        </ul>
      </template>

      <!-- 回答・結果 -->
      <template v-else>
        <div class="head">
          <button type="button" @click="backToList">回の選択へ戻る</button>
          <h2>
            {{ current.title }}
            <span v-if="!current.reviewed" class="badge">未確認</span>
          </h2>
        </div>
        <div class="notes" role="note">
          <p v-if="current.answerSource === 'TAC'">
            正解は TAC の模範解答に基づきます（日本商工会議所の公式解答ではありません）。
          </p>
          <p v-else>
            公式解答がないため、Claude が解いたものです。誤りがありうるので、気づいたら教えてください。
          </p>
        </div>

        <div v-if="results && score" class="summary" role="status">
          <p class="total">合計 {{ score.points }} / {{ score.max }}点（目安）</p>
          <p>
            {{ score.correct }} / {{ results.length }} 問正解（{{ score.percent }}%）。
            1問 {{ POINTS_PER_ITEM }} 点の目安配点。
          </p>
          <button type="button" class="primary" @click="retry">もう一度解く</button>
        </div>

        <ol class="items">
          <li v-for="(item, i) in current.items" :key="item.no" class="item">
            <div class="item-head">
              <h3>第{{ item.no }}問</h3>
              <span
                v-if="results"
                class="mark"
                :class="results[i].correct ? 'ok' : 'ng'"
              >{{ results[i].correct ? '○ 正解' : '× 不正解' }}</span>
            </div>
            <div class="qtext">{{ item.text }}</div>

            <ul class="choices" aria-label="勘定科目の候補">
              <li v-for="c in item.choices" :key="c.key"><b>{{ c.key }}</b> {{ c.account }}</li>
            </ul>

            <template v-for="side in ['debit', 'credit'] as const" :key="side">
              <p class="side-label">{{ sideLabel(side) }}</p>
              <div v-for="(r, ri) in answers[i][side]" :key="ri" class="row">
                <select
                  v-model="r.key"
                  :aria-label="`第${item.no}問 ${sideLabel(side)} ${ri + 1} 行目の記号`"
                  :disabled="!!results"
                >
                  <option value="">—</option>
                  <option v-for="k in MOCK_KEYS" :key="k" :value="k">{{ k }}</option>
                </select>
                <input
                  v-model="r.amount"
                  type="text"
                  inputmode="numeric"
                  placeholder="金額"
                  :aria-label="`第${item.no}問 ${sideLabel(side)} ${ri + 1} 行目の金額`"
                  :disabled="!!results"
                />
              </div>
            </template>

            <div v-if="results && !results[i].correct" class="answer">
              <p v-if="results[i].invalid" class="error">
                記号のみ・金額のみ、または金額が不正な行があるため不正解として扱いました。
              </p>
              <p>あなたの入力:</p>
              <ul>
                <li v-for="(line, li) in describeInput(i, item)" :key="li">{{ line }}</li>
                <li v-if="describeInput(i, item).length === 0">(未入力)</li>
              </ul>
              <p>正解の仕訳:</p>
              <ul>
                <li v-for="(l, li) in item.answer" :key="li">
                  {{ sideLabel(l.side) }} {{ keyOf(item, l.account) }} {{ l.account }} {{ fmt(l.amount) }}
                </li>
              </ul>
            </div>
          </li>
        </ol>

        <div class="actions">
          <button v-if="!results" type="button" class="primary" @click="submit">提出する</button>
          <button v-else type="button" class="primary" @click="retry">もう一度解く</button>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.mock { max-width: 720px; }
.empty { color: var(--vp-c-text-2); }
.notes { font-size: 14px; color: var(--vp-c-text-2); margin-bottom: 12px; }
.notes p { margin: 4px 0; }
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
.sets { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.sets li { margin: 0; }
.set-btn { width: 100%; text-align: left; padding: 8px 12px; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
.set-title { font-weight: 600; }
.set-meta { color: var(--vp-c-text-2); font-size: 14px; }
.head { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.head h2 { margin: 0; border: 0; padding: 0; }
.badge {
  display: inline-block; font-size: 12px; padding: 2px 8px; margin-left: 6px;
  border-radius: 10px; background: var(--vp-c-warning-soft); color: var(--vp-c-warning-1);
  font-weight: 400;
}
.summary { padding: 12px 16px; margin: 12px 0; border-radius: 8px; border-left: 4px solid var(--vp-c-brand-3); background: var(--vp-c-bg-soft); }
.summary p { margin: 4px 0; }
.total { font-size: 20px; font-weight: 700; }
.items { list-style: none; padding: 0; margin: 16px 0; }
.item { padding: 12px 0; border-top: 1px solid var(--vp-c-divider); margin: 0; }
.item-head { display: flex; justify-content: space-between; align-items: center; }
.item-head h3 { margin: 0; font-size: 18px; border: 0; padding: 0; }
.mark { font-weight: 700; }
.mark.ok { color: var(--vp-c-tip-1); }
.mark.ng { color: var(--vp-c-danger-1); }
.qtext { white-space: pre-wrap; line-height: 1.6; margin: 8px 0; overflow-x: auto; }
.choices { list-style: none; padding: 0; margin: 8px 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(10em, 1fr)); gap: 2px 12px; font-size: 14px; }
.choices li { margin: 0; }
.side-label { font-weight: 600; margin: 8px 0 4px; }
.row { display: grid; grid-template-columns: 5em 1fr; gap: 8px; margin-bottom: 8px; }
.row input { min-width: 0; }
.answer { margin-top: 8px; padding: 8px 12px; border-radius: 8px; border-left: 4px solid var(--vp-c-danger-1); background: var(--vp-c-danger-soft); }
.answer p { margin: 4px 0; }
.answer ul { margin: 4px 0; padding-left: 1.2em; }
.error { color: var(--vp-c-danger-1); }
.actions { margin: 16px 0; }
</style>
