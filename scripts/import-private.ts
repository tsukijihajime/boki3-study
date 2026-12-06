import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { csvToQuestions, parseCsv } from '../src/lib/importCsv'
import { checkChapters, validateQuestions, type Question } from '../src/lib/schema'
import { listChapters } from '../src/lib/chapters'

// 手元専用の過去問 CSV（縦持ち）を問題 JSON へ変換する。
// 問題文・解説は標準出力へ出さない（ログ経由の漏えい防止）。
const privateDir = resolve('data/questions/private')
const csvDir = join(privateDir, 'csv')

function guide(): never {
  console.error('import:private: 変換元の CSV がない。')
  console.error(`  ${csvDir} に CSV（UTF-8）を置いてから再実行すること。`)
  console.error('  雛形: docs/private-import-template.csv（列: id, chapter, text, side, account, amount, explanation, reviewed）')
  console.error('  作り方は README の「過去問を手元専用に置く手順」を参照。')
  process.exit(1)
}

if (!existsSync(csvDir)) guide()
const csvFiles = readdirSync(csvDir)
  .filter((n) => n.toLowerCase().endsWith('.csv'))
  .sort()
if (csvFiles.length === 0) guide()

const chapterIds = new Set(listChapters(resolve('site/steps')).map((c) => c.chapter))
const outputs: { name: string; path: string; questions: Question[] }[] = []
let failed = false

for (const name of csvFiles) {
  const text = readFileSync(join(csvDir, name), 'utf8')
  if (text.includes('�')) {
    console.error(`${name}: 文字化けを検出。Excel では「CSV UTF-8（コンマ区切り）」で保存すること。`)
    failed = true
    continue
  }
  const { questions, errors } = csvToQuestions(parseCsv(text), name)
  errors.push(...checkChapters([{ file: name, data: questions }], chapterIds))
  if (errors.length > 0) {
    console.error(`${name}: エラー ${errors.length} 件`)
    for (const e of errors) console.error(`  ${e}`)
    failed = true
    continue
  }
  // 出力先は private 直下に限定する
  const stem = basename(name).replace(/\.csv$/i, '')
  const outPath = resolve(privateDir, `${stem}.json`)
  if (stem === '' || dirname(outPath) !== privateDir) {
    console.error(`${name}: 出力先が private フォルダ直下にならない名前のため処理しない`)
    failed = true
    continue
  }
  outputs.push({ name: `${stem}.json`, path: outPath, questions })
}

// CSV 間の id 重複を検出する
if (!failed) {
  const errors = validateQuestions(outputs.map((o) => ({ file: o.name, data: o.questions })))
  if (errors.length > 0) {
    for (const e of errors) console.error(`  ${e}`)
    failed = true
  }
}

if (failed) {
  console.error('import:private: エラーがあるため何も書き出していない。')
  process.exit(1)
}

mkdirSync(privateDir, { recursive: true })
let total = 0
for (const o of outputs) {
  if (existsSync(o.path)) console.log(`上書き: ${o.name}`)
  writeFileSync(o.path, JSON.stringify(o.questions, null, 2) + '\n', 'utf8')
  console.log(`${o.name}: ${o.questions.length}問を書き出した`)
  total += o.questions.length
}
console.log(`import:private: 合計 ${total}問`)
