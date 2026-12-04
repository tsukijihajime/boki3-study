import type { JournalLine } from './schema'

/** 全角数字・カンマ・前後空白を許容して正の整数に変換。不正は null。 */
export function parseAmount(raw: string): number | null {
  const s = raw
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[,，]/g, '')
    .trim()
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  if (!Number.isSafeInteger(n) || n <= 0) return null
  return n
}

const key = (l: JournalLine) => `${l.side}\t${l.account.trim()}\t${l.amount}`

/** 側・科目・金額を正規化して並べ替え、完全一致で比較する（行順不問・分割入力は不一致）。 */
export function gradeJournal(answer: JournalLine[], input: JournalLine[]): { correct: boolean } {
  if (answer.length !== input.length) return { correct: false }
  const a = answer.map(key).sort()
  const b = input.map(key).sort()
  return { correct: a.every((k, i) => k === b[i]) }
}
