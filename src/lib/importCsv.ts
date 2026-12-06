import { ACCOUNTS } from './accounts'
import { validateQuestions, type JournalLine, type Question } from './schema'

/**
 * RFC4180 準拠の最小 CSV パーサ。
 * ダブルクォート内の改行・カンマ・"" エスケープに対応し、BOM を除去し、CRLF/LF の両方を受け付ける。
 */
export class CsvParseError extends Error {}

export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  let quoteStartRow = 1
  let i = 0
  const endCell = () => {
    row.push(cell)
    cell = ''
  }
  const endRow = () => {
    endCell()
    rows.push(row)
    row = []
  }
  while (i < src.length) {
    const c = src[i]
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      cell += c
      i++
      continue
    }
    if (c === '"' && cell === '') {
      inQuotes = true
      quoteStartRow = rows.length + 1
      i++
    } else if (c === ',') {
      endCell()
      i++
    } else if (c === '\r') {
      endRow()
      i += src[i + 1] === '\n' ? 2 : 1
    } else if (c === '\n') {
      endRow()
      i++
    } else {
      cell += c
      i++
    }
  }
  // 引用符が閉じていない（内容はメッセージに含めない）
  if (inQuotes) throw new CsvParseError(`引用符が閉じていません（行 ${quoteStartRow} 付近）`)
  // 末尾に改行がないデータの最終行を確定する（空なら行を作らない）
  if (cell !== '' || row.length > 0) endRow()
  return rows
}

const REQUIRED_COLUMNS = ['id', 'chapter', 'text', 'side', 'account', 'amount', 'explanation'] as const
const OPTIONAL_COLUMNS = ['reviewed'] as const

const norm = (s: string) => s.normalize('NFKC').trim()

function normalizeSide(raw: string): 'debit' | 'credit' | null {
  const v = norm(raw).toLowerCase()
  if (v === '借方' || v === 'debit') return 'debit'
  if (v === '貸方' || v === 'credit') return 'credit'
  return null
}

/** 「1,000」「¥1,000」「1000円」などを正の安全な整数へ。不正なら null。 */
function normalizeAmount(raw: string): number | null {
  const v = norm(raw).replace(/[¥円\s]/g, '')
  // 桁区切りのカンマは 3 桁ごとの正しい位置だけ許す
  if (!/^\d+$/.test(v) && !/^\d{1,3}(,\d{3})+$/.test(v)) return null
  const n = Number(v.replace(/,/g, ''))
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = tmp
    }
  }
  return prev[b.length]
}

/** 最も近い勘定科目（部分一致または編集距離 2 以内）。なければ null。 */
export function nearestAccount(name: string): string | null {
  let best: string | null = null
  let bestDist = Infinity
  for (const acc of ACCOUNTS) {
    let d = levenshtein(name, acc)
    if (name.length >= 2 && (acc.includes(name) || name.includes(acc))) d = Math.min(d, 1)
    if (d < bestDist) {
      bestDist = d
      best = acc
    }
  }
  return bestDist <= 2 ? best : null
}

/** reviewed 列: true/TRUE/1 は true、false/FALSE/0/空は false、それ以外は null（不正）。 */
function parseReviewed(raw: string): boolean | null {
  const v = norm(raw).toLowerCase()
  if (v === 'true' || v === '1') return true
  if (v === 'false' || v === '0' || v === '') return false
  return null
}

/** 勘定科目など、ユーザーが直すために値が必要なものだけ表示する。長い値（問題文の混入など）は伏せる。 */
const HIDDEN = '(長すぎるため非表示)'
// 勘定科目は ACCOUNTS の最長（12 文字）を超えたら伏せる
const ACCOUNT_SHOW_MAX = 12

// id は 40 文字まで許可。ただしメッセージに埋め込むのは 20 文字以下のときだけ
const MAX_ID_LENGTH = 40
const ID_SHOW_MAX = 20
const showId = (id: string) => (id.length > ID_SHOW_MAX ? HIDDEN : id)

type TextField = 'chapter' | 'text' | 'explanation'

type Draft = {
  id: string
  firstRow: number
  value: Record<TextField, string>
  rowOf: Record<TextField, number>
  reviewed: boolean
  answer: JournalLine[]
  hasRowError: boolean
}

/**
 * 縦持ち形式（1行 = 仕訳の1行）の CSV 行を問題データへ変換する。
 * エラーメッセージには問題文・解説の内容を含めない（ログ経由の漏えい防止）。
 * 行番号は 1 始まりのレコード番号（ヘッダが 1 行目。引用符内の改行は 1 レコードとして数える）。
 */
export function csvToQuestions(
  rows: string[][],
  fileLabel: string,
): { questions: Question[]; errors: string[] } {
  const errors: string[] = []
  if (rows.length === 0) {
    return { questions: [], errors: [`${fileLabel}: CSV が空（ヘッダ行が必要）`] }
  }

  const header = rows[0].map(norm)
  const col = new Map<string, number>()
  const known: readonly string[] = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS]
  // 既知の列名以外の値はヘッダでない行（データ行）の可能性があるため、値は出さず位置だけ示す
  const colLabel = (h: string, idx: number) => (known.includes(h) ? h : `左から ${idx + 1} 番目`)
  header.forEach((h, idx) => {
    if (h === '') return // 末尾の ,, 等による空の列名は無視する
    if (col.has(h)) errors.push(`${fileLabel} 行1: 列名が重複している: ${colLabel(h, idx)}`)
    else col.set(h, idx)
  })
  if (!REQUIRED_COLUMNS.some((name) => col.has(name))) {
    return { questions: [], errors: [`${fileLabel} 行1: ヘッダ行が無い可能性があります（必須の列名が 1 つも見つからない）`] }
  }
  for (const name of REQUIRED_COLUMNS) {
    if (!col.has(name)) errors.push(`${fileLabel} 行1: 必須の列がない: ${name}`)
  }
  header.forEach((h, idx) => {
    if (h !== '' && !known.includes(h)) errors.push(`${fileLabel} 行1: 未知の列（左から ${idx + 1} 番目）`)
  })
  if (errors.length > 0) return { questions: [], errors }

  const get = (r: string[], name: string) => (r[col.get(name) as number] ?? '').trim()
  const drafts = new Map<string, Draft>()

  rows.slice(1).forEach((r, k) => {
    const rowNo = k + 2
    if (r.every((c) => c.trim() === '')) return // 空行は読み飛ばす
    if (r.slice(header.length).some((c) => c.trim() !== '')) {
      errors.push(`${fileLabel} 行${rowNo}: ヘッダより列数が多い（列ずれの可能性）`)
      return
    }
    if (header.some((h, idx) => h === '' && (r[idx] ?? '').trim() !== '')) {
      errors.push(`${fileLabel} 行${rowNo}: 列名のない列に値がある（列ずれの可能性）`)
      return
    }
    const id = norm(get(r, 'id'))
    if (id === '') {
      errors.push(`${fileLabel} 行${rowNo}: id が空`)
      return
    }
    if (id.length > MAX_ID_LENGTH) {
      errors.push(`${fileLabel} 行${rowNo}: id が ${MAX_ID_LENGTH} 文字を超えている（列ずれの可能性）`)
      return
    }
    let d = drafts.get(id)
    if (!d) {
      d = {
        id,
        firstRow: rowNo,
        value: { chapter: '', text: '', explanation: '' },
        rowOf: { chapter: rowNo, text: rowNo, explanation: rowNo },
        reviewed: false,
        answer: [],
        hasRowError: false,
      }
      drafts.set(id, d)
    }
    const draft = d
    const fail = (msg: string) => {
      errors.push(`${fileLabel} 行${rowNo} ${showId(id)}: ${msg}`)
      draft.hasRowError = true
    }

    // 同一 id 内で最初の非空セルを採用し、異なる非空値はエラーにする
    for (const field of ['chapter', 'text', 'explanation'] as const) {
      const v = get(r, field)
      if (v === '') continue
      if (draft.value[field] === '') {
        draft.value[field] = v
        draft.rowOf[field] = rowNo
      } else if (draft.value[field] !== v) {
        fail(`${field} が同じ id の行と一致しない（行${draft.rowOf[field]} と行${rowNo}）`)
      }
    }

    // 同一 id の複数行の reviewed は OR（1 行でも true なら true）
    if (col.has('reviewed')) {
      const rv = parseReviewed(get(r, 'reviewed'))
      if (rv === null) fail(`列 reviewed・行 ${rowNo} の値が不正（true/false/1/0/空のみ）`)
      else if (rv) draft.reviewed = true
    }

    const side = normalizeSide(get(r, 'side'))
    if (side === null) fail(`列 side・行 ${rowNo} の値が不正（借方/貸方 または debit/credit）`)

    const accountRaw = norm(get(r, 'account'))
    if (accountRaw === '') {
      fail('account が空')
    } else if (!ACCOUNTS.includes(accountRaw)) {
      const hidden = accountRaw.length > ACCOUNT_SHOW_MAX
      const near = hidden ? null : nearestAccount(accountRaw)
      fail(
        `勘定科目がリスト外: ${hidden ? HIDDEN : accountRaw}（src/lib/accounts.ts に追加が必要か、表記ゆれの可能性${near ? `。候補: ${near}` : ''}）`,
      )
    }

    const amount = normalizeAmount(get(r, 'amount'))
    if (amount === null) fail(`列 amount・行 ${rowNo} の値が不正（正の整数のみ）`)

    if (side !== null && amount !== null && accountRaw !== '') {
      draft.answer.push({ side, account: accountRaw, amount })
    }
  })

  if (drafts.size === 0 && errors.length === 0) {
    return { questions: [], errors: [`${fileLabel}: データ行がありません（ヘッダのみ）`] }
  }

  const questions: Question[] = []
  for (const d of drafts.values()) {
    for (const field of ['chapter', 'text', 'explanation'] as const) {
      if (d.value[field] === '') {
        errors.push(`${fileLabel} ${showId(d.id)}: ${field} が空（行${d.firstRow}〜）`)
        d.hasRowError = true
      }
    }
    if (d.hasRowError) continue
    questions.push({
      id: d.id,
      set: 'private',
      chapter: d.value.chapter,
      type: 'journal',
      text: d.value.text,
      answer: d.answer,
      explanation: d.value.explanation,
      reviewed: d.reviewed,
    })
  }

  // 行単位で問題がなかった問題だけ、既存のスキーマ規則（借貸一致・同側同科目の重複など）で検証する
  errors.push(...validateQuestions([{ file: fileLabel, data: questions }]))
  return { questions, errors }
}
