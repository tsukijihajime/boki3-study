<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { loadGlossary } from '../../../src/lib/loadGlossary'
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  groupByGojuon,
  searchTerms,
  type Category,
  type Term,
} from '../../../src/lib/glossary'

const terms: Term[] = loadGlossary()
const { theme } = useData()
const chapters = computed(
  () => (theme.value.chapters ?? []) as { chapter: string; title: string; link: string }[],
)

const query = ref('')
const category = ref<Category | 'all'>('all')
const highlightId = ref('')

const filtered = computed(() => searchTerms(terms, query.value, category.value))
const groups = computed(() => groupByGojuon(filtered.value))

// チップの件数は検索語を反映し、分類だけを入れ替えて数える
const counts = computed(() => {
  const base = searchTerms(terms, query.value, 'all')
  const m: Record<string, number> = { all: base.length }
  for (const c of CATEGORY_ORDER) m[c] = base.filter((t) => t.category === c).length
  return m
})

const byName = computed(() => new Map(terms.map((t) => [t.term, t])))

function chapterOf(t: Term) {
  return t.chapter ? chapters.value.find((c) => c.chapter === t.chapter) : undefined
}

function sideLabel(s: 'debit' | 'credit') {
  return s === 'debit' ? '借方' : '貸方'
}

let timer: ReturnType<typeof setTimeout> | undefined
async function focusTerm(id: string) {
  // 絞り込みで隠れている場合は解除してから移動する
  if (!filtered.value.some((t) => t.id === id)) {
    query.value = ''
    category.value = 'all'
  }
  await nextTick()
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ block: 'center' })
  highlightId.value = id
  clearTimeout(timer)
  timer = setTimeout(() => (highlightId.value = ''), 2500)
}

function goRelated(name: string) {
  const t = byName.value.get(name)
  if (!t) return
  history.replaceState(null, '', `#${t.id}`)
  void focusTerm(t.id)
}

function jump(label: string) {
  document.getElementById(`gojuon-${label}`)?.scrollIntoView()
}

// SSR 中は window に触れない。マウント後にハッシュを読む。
onMounted(() => {
  const id = decodeURIComponent(window.location.hash.slice(1))
  if (id && terms.some((t) => t.id === id)) void focusTerm(id)
})
</script>

<template>
  <div class="glossary">
    <p v-if="terms.length === 0" class="empty">用語がまだありません。</p>
    <template v-else>
      <div class="search">
        <label for="glossary-q">用語を検索</label>
        <input
          id="glossary-q"
          v-model="query"
          type="search"
          placeholder="用語・読み・説明で検索（空白区切りで AND）"
          autocomplete="off"
        />
      </div>

      <div class="chips" role="group" aria-label="分類で絞り込み">
        <button
          type="button"
          class="chip"
          :class="{ on: category === 'all' }"
          :aria-pressed="category === 'all'"
          @click="category = 'all'"
        >
          すべて（{{ counts.all }}）
        </button>
        <button
          v-for="c in CATEGORY_ORDER"
          :key="c"
          type="button"
          class="chip"
          :class="{ on: category === c }"
          :aria-pressed="category === c"
          @click="category = c"
        >
          {{ CATEGORY_LABELS[c] }}（{{ counts[c] }}）
        </button>
      </div>

      <p class="total" aria-live="polite">{{ filtered.length }} 語</p>

      <p v-if="filtered.length === 0" class="empty">該当する用語がありません。</p>
      <template v-else>
        <nav class="gojuon" aria-label="五十音ジャンプ">
          <a
            v-for="g in groups"
            :key="g.label"
            :href="`#gojuon-${g.label}`"
            @click.prevent="jump(g.label)"
          >{{ g.label }}</a>
        </nav>

        <section v-for="g in groups" :id="`gojuon-${g.label}`" :key="g.label" class="group">
          <h2>{{ g.label }}行</h2>
          <article
            v-for="t in g.terms"
            :id="t.id"
            :key="t.id"
            class="card"
            :class="{ hl: highlightId === t.id }"
          >
            <h3 class="head">
              <span class="name">{{ t.term }}</span>
              <span class="reading">{{ t.reading }}</span>
              <span class="badge">{{ CATEGORY_LABELS[t.category] }}</span>
              <span v-if="!t.reviewed" class="badge unreviewed">未確認</span>
            </h3>
            <p v-if="t.side" class="side">増える側: {{ sideLabel(t.side) }}</p>
            <p class="def">{{ t.definition }}</p>
            <p v-if="t.example" class="example">例: <code>{{ t.example }}</code></p>
            <p v-if="t.related && t.related.length" class="related">
              関連語:
              <template v-for="(r, i) in t.related" :key="r">
                <button v-if="byName.has(r)" type="button" class="link" @click="goRelated(r)">{{ r }}</button>
                <span v-else>{{ r }}</span><span v-if="i < t.related.length - 1">、</span>
              </template>
            </p>
            <p v-if="chapterOf(t)" class="chapter">
              関連する章: <a :href="withBase(chapterOf(t)!.link)">{{ chapterOf(t)!.title }}</a>
            </p>
            <p v-if="t.note" class="note">{{ t.note }}</p>
          </article>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.empty { color: var(--vp-c-text-3); }
.search { display: flex; flex-direction: column; gap: 4px; margin: 12px 0; }
.search label { font-size: 14px; color: var(--vp-c-text-2); }
.search input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 12px;
  font-size: 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
}
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.chip {
  padding: 4px 12px;
  font-size: 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  cursor: pointer;
}
.chip.on {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-white);
}
.total { font-size: 14px; color: var(--vp-c-text-2); margin: 8px 0; }
.gojuon { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; position: sticky; top: var(--vp-nav-height, 64px); background: var(--vp-c-bg); padding: 6px 0; z-index: 1; }
.gojuon a {
  display: inline-block;
  min-width: 32px;
  text-align: center;
  padding: 4px 8px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  text-decoration: none;
}
.group { scroll-margin-top: 120px; }
.group h2 { margin-top: 24px; }
.card {
  padding: 12px 14px;
  margin: 12px 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  scroll-margin-top: 120px;
  overflow-wrap: anywhere;
}
.card.hl { outline: 2px solid var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
.card p { margin: 6px 0; line-height: 1.7; }
.head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; margin: 0 0 4px; font-size: 18px; border: 0; padding: 0; }
.name { font-weight: 700; }
.reading { font-size: 14px; font-weight: 400; color: var(--vp-c-text-2); }
.badge {
  font-size: 12px;
  font-weight: 400;
  padding: 1px 8px;
  border-radius: 10px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
}
.badge.unreviewed { background: var(--vp-c-warning-soft); color: var(--vp-c-warning-1); }
.side { font-size: 14px; color: var(--vp-c-text-2); }
.example code { font-family: var(--vp-font-family-mono); white-space: pre-wrap; }
.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--vp-c-brand-1);
  cursor: pointer;
  font: inherit;
  text-decoration: underline;
}
.note {
  font-size: 14px;
  padding: 6px 10px;
  border-left: 3px solid var(--vp-c-warning-1);
  background: var(--vp-c-warning-soft);
  border-radius: 4px;
}
</style>
