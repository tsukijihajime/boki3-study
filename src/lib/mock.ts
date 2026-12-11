import { gradeJournal } from './grade'
import type { JournalLine } from './schema'

export type MockChoice = { key: string; account: string }
export type MockItem = { no: number; text: string; choices: MockChoice[]; answer: JournalLine[] }
export type MockSet = {
  id: string
  title: string
  source: string
  answerSource: 'TAC' | 'self-solved'
  reviewed: boolean
  items: MockItem[]
}

export const MOCK_KEYS = ['ア', 'イ', 'ウ', 'エ', 'オ', 'カ'] as const
export const POINTS_PER_ITEM = 3

const ANSWER_SOURCES = ['TAC', 'self-solved']

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** メッセージに埋め込む値。長い値（列ずれで本文が入った可能性）は伏せる。 */
const show = (v: unknown) => {
  const s = String(v)
  return s.length > 12 ? '(長すぎるため非表示)' : s
}

export function validateMockSets(items: { file: string; data: unknown }[]): string[] {
  const errors: string[] = []
  const seen = new Map<string, string[]>()

  for (const { file, data } of items) {
    if (!isObj(data)) {
      errors.push(`${file}: 模試データがオブジェクトではない`)
      continue
    }
    const setErr = (msg: string) => errors.push(`${file}: ${msg}`)
    if (!isStr(data.id)) setErr('id が空または文字列ではない')
    else seen.set(data.id, [...(seen.get(data.id) ?? []), file])
    if (!isStr(data.title)) setErr('title が空または文字列ではない')
    if (!isStr(data.source)) setErr('source が空または文字列ではない')
    if (typeof data.answerSource !== 'string' || !ANSWER_SOURCES.includes(data.answerSource)) {
      setErr('answerSource が TAC / self-solved ではない')
    }
    if (typeof data.reviewed !== 'boolean') setErr('reviewed が真偽値ではない（欠落含む）')
    if (!Array.isArray(data.items) || data.items.length === 0) {
      setErr('items が空または配列ではない')
      continue
    }

    data.items.forEach((raw: unknown, idx: number) => {
      if (!isObj(raw)) {
        setErr(`items[${idx}] がオブジェクトではない`)
        return
      }
      const label = typeof raw.no === 'number' && Number.isSafeInteger(raw.no) ? `no=${raw.no}` : `index=${idx}`
      const err = (msg: string) => errors.push(`${file} ${label}: ${msg}`)

      if (raw.no !== idx + 1) err(`no が連番（${idx + 1}）ではない`)
      if (!isStr(raw.text)) err('text が空または文字列ではない')

      // 選択肢
      const accounts = new Set<string>()
      if (!Array.isArray(raw.choices) || raw.choices.length !== MOCK_KEYS.length) {
        err(`choices が ${MOCK_KEYS.length} 個ではない`)
      } else {
        raw.choices.forEach((c: unknown, ci: number) => {
          if (!isObj(c)) {
            err(`choices[${ci}] がオブジェクトではない`)
            return
          }
          if (c.key !== MOCK_KEYS[ci]) err(`choices[${ci}] の key が ${MOCK_KEYS[ci]} ではない: ${show(c.key)}`)
          if (!isStr(c.account)) err(`choices[${ci}] の account が空または文字列ではない`)
          else if (accounts.has(c.account)) err(`choices[${ci}] の account が重複: ${show(c.account)}`)
          else accounts.add(c.account)
        })
      }

      // 正解仕訳
      if (!Array.isArray(raw.answer) || raw.answer.length === 0) {
        err('answer が空または配列ではない')
        return
      }
      let debit = 0
      let credit = 0
      let linesOk = true
      const seenKeys = new Set<string>()
      raw.answer.forEach((line: unknown, li: number) => {
        if (!isObj(line)) {
          err(`answer[${li}] がオブジェクトではない`)
          linesOk = false
          return
        }
        const { side, account, amount } = line
        if (side !== 'debit' && side !== 'credit') {
          err(`answer[${li}] の side が不正`)
          linesOk = false
        }
        if (typeof account !== 'string' || !accounts.has(account)) {
          err(`answer[${li}] の科目が choices にない: ${show(account)}`)
        }
        const amountOk = typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0
        if (!amountOk) {
          err(`answer[${li}] の amount が正の安全な整数ではない: ${show(amount)}`)
          linesOk = false
        }
        if (side === 'debit' || side === 'credit') {
          const k = `${side}:${String(account)}`
          if (seenKeys.has(k)) {
            err(`同じ科目が${side === 'debit' ? '借方' : '貸方'}に複数行ある（合算すること）: ${show(account)}`)
          }
          seenKeys.add(k)
          if (amountOk) {
            if (side === 'debit') debit += amount as number
            else credit += amount as number
          }
        }
      })
      if (linesOk && debit !== credit) err(`借方合計 ${debit} と貸方合計 ${credit} が不一致`)
    })
  }

  for (const [id, files] of seen) {
    if (files.length > 1) errors.push(`セット id 重複: ${show(id)} (${files.join(', ')})`)
  }
  return errors
}

/** 記号入力を科目へ変換し、同側同科目を合算して gradeJournal で比較する。 */
export function gradeMockItem(
  item: MockItem,
  input: { side: 'debit' | 'credit'; key: string; amount: number }[],
): { correct: boolean } {
  if (input.length === 0) return { correct: false }
  const byKey = new Map(item.choices.map((c) => [c.key, c.account]))
  const sums = new Map<string, JournalLine>()
  for (const row of input) {
    const account = byKey.get(row.key)
    if (account === undefined) return { correct: false }
    const k = `${row.side}\t${account}`
    const prev = sums.get(k)
    if (prev) prev.amount += row.amount
    else sums.set(k, { side: row.side, account, amount: row.amount })
  }
  return gradeJournal(item.answer, [...sums.values()])
}

/** 各問の入力行数。基本は借方・貸方とも 3 行。正解の行数がそれを超える問は、その行数まで増やす。 */
export function rowsFor(item: MockItem): { debit: number; credit: number } {
  const count = (side: 'debit' | 'credit') => item.answer.filter((l) => l.side === side).length
  return { debit: Math.max(3, count('debit')), credit: Math.max(3, count('credit')) }
}

export function scoreMock(results: boolean[]): { correct: number; points: number; max: number; percent: number } {
  const correct = results.filter(Boolean).length
  const points = correct * POINTS_PER_ITEM
  const max = results.length * POINTS_PER_ITEM
  return { correct, points, max, percent: max === 0 ? 0 : Math.floor((points * 100) / max) }
}
