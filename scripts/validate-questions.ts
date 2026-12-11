
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { validateQuestions, checkSetFolder, checkChapters } from '../src/lib/schema'
import { validateMockSets } from '../src/lib/mock'
import { listChapters } from '../src/lib/chapters'

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p))
    else if (name.endsWith('.json')) out.push(p)
  }
  return out
}

const root = resolve('data/questions')
const errors: string[] = []
const items: { file: string; data: unknown }[] = []
const mockItems: { file: string; data: unknown }[] = []
for (const f of walk(root)) {
  const file = f.slice(root.length + 1).split(sep).join('/')
  try {
    const data: unknown = JSON.parse(readFileSync(f, 'utf8'))
    // private/mock/ 配下は模擬試験セット（問題配列ではない）なので別検証へ回す
    if (file.startsWith('private/mock/')) mockItems.push({ file, data })
    else items.push({ file, data })
  } catch (e) {
    // private 配下は本文が混ざりうるため e.message を出さず、位置情報のみ示す
    if (file.startsWith('private/')) {
      const msg = (e as Error).message
      const lc = /line (\d+) column (\d+)/.exec(msg)
      const pos = /position (\d+)/.exec(msg)
      let where = ''
      if (lc) {
        where = `（${lc[1]} 行目 ${lc[2]} 桁付近）`
      } else if (pos) {
        const head = readFileSync(f, 'utf8').slice(0, Number(pos[1]))
        where = `（${head.split('\n').length} 行目 ${head.length - head.lastIndexOf('\n')} 桁付近）`
      }
      errors.push(`${file}: JSON の解析に失敗${where || '（位置情報のみ）'}`)
    } else {
      errors.push(`${file}: JSON の解析に失敗: ${(e as Error).message}`)
    }
  }
}
errors.push(...validateQuestions(items))
errors.push(...validateMockSets(mockItems))
errors.push(...checkSetFolder(items))
const chapterIds = new Set(listChapters(resolve('site/steps')).map((c) => c.chapter))
errors.push(...checkChapters(items, chapterIds))
if (errors.length > 0) {
  console.error('validate: 問題データにエラーがある:')
  for (const e of errors) console.error(`  ${e}`)
  process.exit(1)
}
console.log(`validate: OK（${items.length} ファイル${mockItems.length > 0 ? `、模試 ${mockItems.length} ファイル` : ''}）`)
