// 用語集のデータ型・検証・五十音分類・検索

export type Category =
  | 'asset' | 'liability' | 'equity' | 'revenue' | 'expense'
  | 'basic' | 'transaction' | 'book' | 'closing' | 'tax'

export type Term = {
  id: string
  term: string
  reading: string
  category: Category
  definition: string
  side?: 'debit' | 'credit'
  example?: string
  related?: string[]
  chapter?: string
  note?: string
  reviewed: boolean
}

export const CATEGORY_LABELS: Record<Category, string> = {
  asset: '資産',
  liability: '負債',
  equity: '純資産',
  revenue: '収益',
  expense: '費用',
  basic: '基本用語',
  transaction: '取引',
  book: '帳簿',
  closing: '決算',
  tax: '税金',
}

export const CATEGORY_ORDER: Category[] = [
  'asset', 'liability', 'equity', 'revenue', 'expense',
  'basic', 'transaction', 'book', 'closing', 'tax',
]

const ACCOUNT_CATEGORIES: Category[] = ['asset', 'liability', 'equity', 'revenue', 'expense']

// 資産・負債・純資産・収益・費用のどれにも当たらない特殊な勘定科目。category と side の必須検査から除く。
const SPECIAL_ACCOUNTS: readonly string[] = ['現金過不足', '損益']

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
// ひらがな（ゔ・ゕ・ゖ・ゐ・ゑ を含む）・長音・中点。ひらがなを 1 字以上含むこと（rowOf が分類できる文字集合と一致させる）
const READING_RE = /^[ぁ-ゖー・]+$/
const HIRAGANA_RE = /[ぁ-ゖ]/

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function validateGlossary(
  data: unknown,
  chapterIds: Set<string>,
  accounts: readonly string[],
): string[] {
  const errors: string[] = []
  if (!isObj(data) || !Array.isArray(data.terms)) {
    return ['ルートは { "terms": [...] } の形式にすること']
  }
  const list: unknown[] = data.terms

  // 用語名の集合（関連語の参照切れ・科目の収録確認に使う）
  const names = new Set<string>()
  for (const t of list) {
    if (isObj(t) && typeof t.term === 'string' && t.term !== '') names.add(t.term)
  }

  const seenIds = new Set<string>()
  const seenTerms = new Set<string>()
  list.forEach((t, i) => {
    if (!isObj(t)) {
      errors.push(`terms[${i}]: オブジェクトでない`)
      return
    }
    const label = typeof t.term === 'string' && t.term !== '' ? `用語「${t.term}」` : `terms[${i}]`
    const err = (m: string) => errors.push(`${label}: ${m}`)

    if (typeof t.id !== 'string' || !ID_RE.test(t.id)) {
      err('id は英数小文字とハイフンの kebab-case にすること')
    } else if (seenIds.has(t.id)) {
      err(`id「${t.id}」が重複`)
    } else seenIds.add(t.id)

    if (typeof t.term !== 'string' || t.term.trim() === '') {
      err('term が空')
    } else if (seenTerms.has(t.term)) {
      err('term が重複')
    } else seenTerms.add(t.term)

    if (typeof t.reading !== 'string' || t.reading === '') {
      err('reading が空')
    } else if (!READING_RE.test(t.reading) || !HIRAGANA_RE.test(t.reading)) {
      err('reading はひらがな・長音「ー」・中点「・」のみで、ひらがなを 1 字以上含めること')
    }

    if (typeof t.category !== 'string' || !(CATEGORY_ORDER as string[]).includes(t.category)) {
      err('category が許容値でない')
    }

    if (typeof t.definition !== 'string' || t.definition.trim() === '' || t.definition.length > 400) {
      err('definition は 1〜400 字にすること')
    }

    if (t.example !== undefined) {
      if (typeof t.example !== 'string' || t.example.trim() === '' || t.example.length > 200) {
        err('example は 1〜200 字の文字列にすること')
      }
    }

    if (t.side !== undefined && t.side !== 'debit' && t.side !== 'credit') {
      err('side は debit か credit にすること')
    }

    if (t.related !== undefined) {
      if (!Array.isArray(t.related)) {
        err('related は配列にすること')
      } else {
        const seenRel = new Set<unknown>()
        for (const r of t.related) {
          if (seenRel.has(r)) err(`related「${String(r)}」が重複`)
          seenRel.add(r)
          if (typeof r !== 'string' || !names.has(r)) {
            err(`related「${String(r)}」が用語集に存在しない`)
          } else if (r === t.term) {
            err('related に自分自身は指定できない')
          }
        }
      }
    }

    if (t.chapter !== undefined) {
      if (typeof t.chapter !== 'string' || !chapterIds.has(t.chapter)) {
        err(`chapter「${String(t.chapter)}」が存在しない`)
      }
    }

    if (t.note !== undefined && (typeof t.note !== 'string' || t.note.trim() === '')) {
      err('note は空でない文字列にすること')
    }
    if (typeof t.reviewed !== 'boolean') err('reviewed は真偽値にすること')

    // 勘定科目に当たる用語は分類と増える側が必須（5要素に当たらない特殊な科目は除く）
    if (typeof t.term === 'string' && accounts.includes(t.term) && !SPECIAL_ACCOUNTS.includes(t.term)) {
      if (!ACCOUNT_CATEGORIES.includes(t.category as Category)) {
        err('勘定科目の category は資産・負債・純資産・収益・費用のいずれかにすること')
      }
      if (t.side === undefined) err('勘定科目には side が必要')
    }
  })

  for (const a of accounts) {
    if (!names.has(a)) errors.push(`勘定科目が用語集に未収録: ${a}`)
  }
  return errors
}

const ROWS: [string, string][] = [
  ['あ', 'あいうえお'],
  ['か', 'かきくけこ'],
  ['さ', 'さしすせそ'],
  ['た', 'たちつてと'],
  ['な', 'なにぬねの'],
  ['は', 'はひふへほ'],
  ['ま', 'まみむめも'],
  ['や', 'やゆよ'],
  ['ら', 'らりるれろ'],
  ['わ', 'わゐゑをん'],
]
const SMALL: Record<string, string> = {
  ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お',
  っ: 'つ', ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ', ゕ: 'か', ゖ: 'け',
}

function rowOf(reading: string): string | null {
  for (const ch of reading) {
    // 濁点・半濁点を分離して清音へ
    const base = ch.normalize('NFD').replace(/[\u3099\u309A]/g, '')
    const c = SMALL[base] ?? base
    for (const [label, chars] of ROWS) if (chars.includes(c)) return label
    // 長音・中点などは次の文字を見る
  }
  return null
}

export function groupByGojuon(terms: Term[]): { label: string; terms: Term[] }[] {
  const buckets = new Map<string, Term[]>()
  for (const t of terms) {
    const label = rowOf(t.reading)
    if (!label) continue
    if (!buckets.has(label)) buckets.set(label, [])
    buckets.get(label)!.push(t)
  }
  return ROWS.filter(([label]) => buckets.has(label)).map(([label]) => ({
    label,
    terms: buckets.get(label)!.sort((a, b) => (a.reading < b.reading ? -1 : a.reading > b.reading ? 1 : 0)),
  }))
}

/** 検索用の正規化: NFKC・小文字・カタカナ→ひらがな */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

export function searchTerms(terms: Term[], query: string, category: Category | 'all' = 'all'): Term[] {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean)
  return terms.filter((t) => {
    if (category !== 'all' && t.category !== category) return false
    if (words.length === 0) return true
    const hay = normalizeForSearch([t.term, t.reading, t.definition, t.example ?? ''].join('\n'))
    return words.every((w) => hay.includes(w))
  })
}
