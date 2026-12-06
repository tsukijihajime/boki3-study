import { ACCOUNTS } from './accounts'

export type JournalLine = { side: 'debit' | 'credit'; account: string; amount: number }

export type Question = {
  id: string
  set: 'public' | 'private'
  chapter: string
  type: 'journal'
  text: string
  answer: JournalLine[]
  explanation: string
  reviewed: boolean
}

/** メッセージに埋め込む id。長い id（列ずれで本文が入った可能性）は伏せる。 */
export const showId = (id: string) => (id.length > 20 ? '(長すぎるため非表示)' : id)

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0

export function validateQuestions(items: { file: string; data: unknown }[]): string[] {
  const errors: string[] = []
  const seen = new Map<string, string[]>()

  for (const { file, data } of items) {
    if (!Array.isArray(data)) {
      errors.push(`${file}: 問題データが配列ではない`)
      continue
    }
    data.forEach((raw, idx) => {
      if (!isObj(raw)) {
        errors.push(`${file}[${idx}]: 問題がオブジェクトではない`)
        return
      }
      const id = isStr(raw.id) ? raw.id : `(index ${idx})`
      const err = (msg: string) => errors.push(`${file} ${showId(id)}: ${msg}`)

      if (!isStr(raw.id)) err('id が文字列ではない')
      else seen.set(raw.id, [...(seen.get(raw.id) ?? []), file])

      if (raw.set !== 'public' && raw.set !== 'private') err('set が public/private ではない')
      if (!isStr(raw.chapter)) err('chapter が文字列ではない')
      if (raw.type !== 'journal') err(`type が不正: ${String(raw.type)}`)
      if (!isStr(raw.text)) err('text が文字列ではない')
      if (!isStr(raw.explanation)) err('explanation が文字列ではない')
      if (typeof raw.reviewed !== 'boolean') err('reviewed が真偽値ではない（欠落含む）')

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
        if (typeof account !== 'string' || !ACCOUNTS.includes(account)) {
          err(`answer[${li}] の科目がリスト外: ${String(account)}`)
        }
        if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
          err(`answer[${li}] の amount が正の安全な整数ではない: ${String(amount)}`)
          linesOk = false
        }
        if (side === 'debit' || side === 'credit') {
          const key = `${side}:${String(account)}`
          if (seenKeys.has(key)) {
            err(`同じ科目が${side === 'debit' ? '借方' : '貸方'}に複数行ある（合算すること）: ${String(account)}`)
          }
          seenKeys.add(key)
          if (typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0) {
            if (side === 'debit') debit += amount
            else credit += amount
          }
        }
      })
      if (linesOk && debit !== credit) {
        err(`借方合計 ${debit} と貸方合計 ${credit} が不一致`)
      }
    })
  }

  for (const [id, files] of seen) {
    if (files.length > 1) errors.push(`id 重複: ${id} (${files.join(', ')})`)
  }
  return errors
}

type Item = { file: string; data: unknown }

function eachQuestion(items: Item[], fn: (file: string, id: string, q: Record<string, unknown>) => void) {
  for (const { file, data } of items) {
    if (!Array.isArray(data)) continue
    data.forEach((raw, idx) => {
      if (isObj(raw)) fn(file, isStr(raw.id) ? raw.id : `(index ${idx})`, raw)
    })
  }
}

/** public/ 配下は set:"public"、private/ 配下は set:"private" であること（check-dist の印を保証する）。 */
export function checkSetFolder(items: Item[]): string[] {
  const errors: string[] = []
  eachQuestion(items, (file, id, q) => {
    const expected = file.startsWith('public/') ? 'public' : file.startsWith('private/') ? 'private' : null
    if (expected && q.set !== expected) {
      errors.push(`${file} ${showId(id)}: ${expected} フォルダの問題は set が "${expected}" でなければならない（現在: ${String(q.set)}）`)
    }
  })
  return errors
}

/** 各問題の chapter が解説の章 ID として存在すること。 */
export function checkChapters(items: Item[], chapterIds: ReadonlySet<string>): string[] {
  const errors: string[] = []
  eachQuestion(items, (file, id, q) => {
    if (isStr(q.chapter) && !chapterIds.has(q.chapter)) {
      // 列ずれ等で問題文が chapter に入っていても、長い値はログへ出さない
      const shown = q.chapter.length > 12 ? '(長すぎるため非表示)' : q.chapter
      errors.push(`${file} ${showId(id)}: 未知の chapter: ${shown}`)
    }
  })
  return errors
}
