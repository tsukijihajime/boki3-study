
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

// set: "private" の各種表記（JSON / 圧縮後 JS のキー引用符あり・なし、引用符の種類、空白・改行）
// JSON.parse("…") 内のエスケープ形式（\"set\":\"private\"）も対象にするため、引用符の前に任意のバックスラッシュを許す
const PRIVATE_SET = /\\*["'`]?\bset\b\\*["'`]?\s*[:=]\s*\\*["'`]private\\*["'`]/

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p))
    else out.push(p)
  }
  return out
}

export function findPrivateLeak(distDir: string): string[] {
  const hits: string[] = []
  for (const f of walk(distDir)) {
    if (PRIVATE_SET.test(readFileSync(f, 'utf8'))) {
      hits.push(relative(distDir, f).split(sep).join('/'))
    }
  }
  return hits.sort()
}

// ローカルの private 問題の id / text が dist に含まれていないかも確認する（ファイルがある環境のみ）
export function findPrivateContentLeak(distDir: string, privateDir: string): string[] {
  if (!existsSync(privateDir)) return []
  const needles: string[] = []
  for (const name of readdirSync(privateDir).filter((n) => n.endsWith('.json'))) {
    try {
      const data = JSON.parse(readFileSync(join(privateDir, name), 'utf8'))
      if (Array.isArray(data)) {
        for (const q of data) {
          if (q && typeof q.text === 'string' && q.text.length >= 8) needles.push(q.text)
          if (q && typeof q.explanation === 'string' && q.explanation.length >= 8) needles.push(q.explanation)
        }
      }
    } catch {
      /* validate 側で検出する */
    }
  }
  // 模擬試験（private/mock/*.json）の問題文も対象にする
  const mockDir = join(privateDir, 'mock')
  if (existsSync(mockDir)) {
    for (const name of readdirSync(mockDir).filter((n) => n.endsWith('.json'))) {
      try {
        const data = JSON.parse(readFileSync(join(mockDir, name), 'utf8'))
        // セットの title / id も照合語にする（短い語は誤検知防止のため除外）
        for (const k of ['title', 'id']) {
          if (data && typeof data[k] === 'string' && data[k].length >= 8) needles.push(data[k])
        }
        if (data && Array.isArray(data.items)) {
          for (const it of data.items) {
            if (it && typeof it.text === 'string' && it.text.length >= 8) needles.push(it.text)
            // 正解は「科目+金額」の連結のみ（科目名だけでは短く誤検知する）。金額 5 桁以上に限る
            if (it && Array.isArray(it.answer)) {
              for (const l of it.answer) {
                if (l && typeof l.account === 'string' && Number.isSafeInteger(l.amount) && l.amount >= 10000) {
                  needles.push(`${l.account}${l.amount}`, `${l.account}${l.amount.toLocaleString('en-US')}`)
                }
              }
            }
          }
        }
      } catch {
        /* validate 側で検出する */
      }
    }
  }
  if (needles.length === 0) return []
  const hits: string[] = []
  for (const f of walk(distDir)) {
    const body = readFileSync(f, 'utf8')
    if (needles.some((n) => body.includes(n) || body.includes(JSON.stringify(n).slice(1, -1)))) {
      hits.push(relative(distDir, f).split(sep).join('/'))
    }
  }
  return hits.sort()
}
