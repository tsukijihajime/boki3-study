
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { validateQuestions, checkSetFolder, checkChapters } from '../src/lib/schema'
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
for (const f of walk(root)) {
  const file = f.slice(root.length + 1).split(sep).join('/')
  try {
    items.push({ file, data: JSON.parse(readFileSync(f, 'utf8')) })
  } catch (e) {
    errors.push(`${file}: JSON の解析に失敗: ${(e as Error).message}`)
  }
}
errors.push(...validateQuestions(items))
errors.push(...checkSetFolder(items))
const chapterIds = new Set(listChapters(resolve('site/steps')).map((c) => c.chapter))
errors.push(...checkChapters(items, chapterIds))
if (errors.length > 0) {
  console.error('validate: 問題データにエラーがある:')
  for (const e of errors) console.error(`  ${e}`)
  process.exit(1)
}
console.log(`validate: OK（${items.length} ファイル）`)
