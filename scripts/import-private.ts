import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { CsvParseError, csvToQuestions, parseCsv } from '../src/lib/importCsv'
import { checkChapters, validateQuestions, type Question } from '../src/lib/schema'
import { listChapters } from '../src/lib/chapters'

// 手元専用の過去問 CSV（縦持ち）を問題 JSON へ変換する。
// 問題文・解説は標準出力・標準エラーへ出さない（ログ経由の漏えい防止）。
const questionsDir = resolve('data/questions')
const privateDir = join(questionsDir, 'private')
const publicDir = join(questionsDir, 'public')
const csvDir = join(privateDir, 'csv')

function guide(): never {
  console.error('import:private: 変換元の CSV がない。')
  console.error(`  ${csvDir} に CSV（UTF-8）を置いてから再実行すること。`)
  console.error('  雛形: docs/private-import-template.csv（列: id, chapter, text, side, account, amount, explanation, reviewed）')
  console.error('  作り方は README の「過去問を手元専用に置く手順」を参照。')
  process.exit(1)
}

/** ディレクトリ直下の通常ファイル名（フォルダ・symlink は除く）。 */
function listFiles(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith(ext))
    .map((d) => d.name)
    .sort()
}

if (!existsSync(csvDir)) guide()
const csvFiles = listFiles(csvDir, '.csv')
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
  let rows: string[][]
  try {
    rows = parseCsv(text)
  } catch (e) {
    if (!(e instanceof CsvParseError)) throw e
    console.error(`${name}: ${e.message}`)
    failed = true
    continue
  }
  const { questions, errors } = csvToQuestions(rows, name)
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
  if (existsSync(outPath) && lstatSync(outPath).isSymbolicLink()) {
    console.error(`${name}: 出力先 ${stem}.json がシンボリックリンクのため処理しない`)
    failed = true
    continue
  }
  outputs.push({ name: `${stem}.json`, path: outPath, questions })
}

// id 重複の検出: 今回の出力 + public/*.json + 今回の出力対象でない既存の private/*.json
if (!failed) {
  const items: { file: string; data: unknown }[] = outputs.map((o) => ({ file: `private/${o.name}`, data: o.questions }))
  const outNames = new Set(outputs.map((o) => o.name))
  const others: [string, string][] = [
    ...listFiles(publicDir, '.json').map((n): [string, string] => [`public/${n}`, join(publicDir, n)]),
    ...listFiles(privateDir, '.json')
      .filter((n) => !outNames.has(n))
      .map((n): [string, string] => [`private/${n}`, join(privateDir, n)]),
  ]
  for (const [label, path] of others) {
    try {
      items.push({ file: label, data: JSON.parse(readFileSync(path, 'utf8')) })
    } catch {
      // 解析エラーの詳細には内容の断片が含まれうるため表示しない
      console.error(`${label}: JSON の解析に失敗したため id 重複を確認できない`)
      failed = true
    }
  }
  if (!failed) {
    for (const e of validateQuestions(items).filter((m) => m.startsWith('id 重複'))) {
      console.error(`  ${e}`)
      failed = true
    }
  }
}

if (failed) {
  console.error('import:private: エラーがあるため何も書き出していない。')
  process.exit(1)
}

// CSV に対応しない既存 JSON（古い CSV を消した後などに残る）は警告のみ
const stems = new Set(csvFiles.map((n) => basename(n).replace(/\.csv$/i, '')))
for (const n of listFiles(privateDir, '.json')) {
  if (!stems.has(n.replace(/\.json$/, ''))) {
    console.warn(`警告: CSV に対応しない既存 JSON: ${n}（残っています。不要なら手動で削除すること）`)
  }
}

mkdirSync(privateDir, { recursive: true })
// 一時ファイル名にプロセス ID を含める。同名が既にあれば削除せず失敗扱いにする（書き出し前に全件確認）
const tmpOf = (name: string) => join(privateDir, `.${name}.${process.pid}.tmp`)
for (const o of outputs) {
  if (existsSync(tmpOf(o.name))) {
    console.error(`${o.name}: 一時ファイル ${basename(tmpOf(o.name))} が既にあるため書き出せない。内容を確認して手動で削除すること。`)
    failed = true
  }
}
if (failed) {
  console.error('import:private: エラーがあるため何も書き出していない。')
  process.exit(1)
}

let total = 0
for (const o of outputs) {
  if (existsSync(o.path)) console.log(`上書き: ${o.name}`)
  // 一時ファイルに書いてから置き換える（書き込み途中の失敗で既存 JSON を壊さない）
  const tmp = tmpOf(o.name)
  try {
    writeFileSync(tmp, JSON.stringify(o.questions, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })
    renameSync(tmp, o.path)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') rmSync(tmp, { force: true })
    // スタックトレースは出さない（パスや内容の漏えい防止）
    console.error(`${o.name}: 書き出しに失敗（${(e as NodeJS.ErrnoException).code ?? 'unknown'}）。`)
    process.exit(1)
  }
  console.log(`${o.name}: ${o.questions.length}問を書き出した`)
  total += o.questions.length
}
console.log(`import:private: 合計 ${total}問`)
