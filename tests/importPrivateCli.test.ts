import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

// CLI を一時ディレクトリを cwd にして実行する（repo の data/questions/private は使わない）
const repo = resolve(__dirname, '..')
const tsxCli = join(repo, 'node_modules/tsx/dist/cli.mjs')
const script = join(repo, 'scripts/import-private.ts')

let work: string
const priv = () => join(work, 'data/questions/private')
const HEADER = 'id,chapter,text,side,account,amount,explanation,reviewed\n'
const GOOD = (id: string) => `${HEADER}${id},step1-ch2,架空問題,借方,現金,100,解説,true\n${id},,,貸方,売上,100,,\n`

const run = () => spawnSync(process.execPath, [tsxCli, script], { cwd: work, encoding: 'utf8', timeout: 15000 })
const put = (rel: string, body: string) => {
  const p = join(work, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, body)
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'import-private-'))
  put('site/steps/step1/ch2.md', '---\nchapter: step1-ch2\ntitle: t\norder: 1\n---\n# t\n')
})
afterEach(() => rmSync(work, { recursive: true, force: true }))

// tsx を子プロセスで起動するため、このファイルだけタイムアウトを延ばす
vi.setConfig({ testTimeout: 20000 })

describe('import-private CLI', () => {
  it('正常: JSON を書き出し、問題文は出力に出ない', () => {
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    const r = run()
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('a.json: 1問を書き出した')
    expect(r.stdout + r.stderr).not.toContain('架空問題')
    const json = JSON.parse(readFileSync(join(priv(), 'a.json'), 'utf8'))
    expect(json[0]).toMatchObject({ id: 'p-1', set: 'private' })
    expect(readdirSync(priv()).filter((n) => n.endsWith('.tmp'))).toEqual([])
  })

  it('CSV が無ければ非ゼロ終了', () => {
    expect(run().status).toBe(1)
    mkdirSync(join(priv(), 'csv'), { recursive: true })
    expect(run().status).toBe(1)
  })

  it('1ファイルでもエラーなら何も書かず非ゼロ終了（原子性）', () => {
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    put('data/questions/private/csv/b.csv', `${HEADER}p-2,step1-ch2,秘密の問題文,借方,現金,100,解説,\np-2,,,貸方,売上,90,,\n`)
    const r = run()
    expect(r.status).toBe(1)
    expect(existsSync(join(priv(), 'a.json'))).toBe(false)
    expect(r.stderr).toContain('b.csv')
    expect(r.stdout + r.stderr).not.toContain('秘密')
  })

  it('引用符が閉じていなければ非ゼロ終了で内容を出さない', () => {
    put('data/questions/private/csv/a.csv', `${HEADER}p-1,step1-ch2,"秘密の問題文\n`)
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('引用符が閉じていません')
    expect(r.stdout + r.stderr).not.toContain('秘密')
  })

  it('chapter に問題文が入っていても出力に出ない', () => {
    put(
      'data/questions/private/csv/a.csv',
      `${HEADER}p-1,これは問題文に相当する長い文字列です。ここに出てはいけない,T,借方,現金,100,E,\np-1,,,貸方,売上,100,,\n`,
    )
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).not.toContain('ここに出てはいけない')
  })

  it('public と id が重複すれば何も書かず非ゼロ終了', () => {
    put('data/questions/public/pub.json', JSON.stringify([{ id: 'p-1', set: 'public' }]))
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('id 重複: p-1')
    expect(r.stderr).toContain('public/pub.json')
    expect(existsSync(join(priv(), 'a.json'))).toBe(false)
  })

  it('出力対象でない既存 private JSON と id が重複すれば非ゼロ終了', () => {
    put('data/questions/private/old.json', JSON.stringify([{ id: 'p-1', set: 'private' }]))
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('private/old.json')
  })

  it('CSV に対応しない既存 JSON は警告のみ、上書き時は表示する', () => {
    put('data/questions/private/old.json', JSON.stringify([{ id: 'other', set: 'private' }]))
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    expect(run().status).toBe(0)
    const r = run()
    expect(r.status).toBe(0)
    expect(r.stderr).toContain('CSV に対応しない既存 JSON: old.json')
    expect(r.stdout).toContain('上書き: a.json')
  })

  it('フォルダ名が .csv でも落ちない', () => {
    mkdirSync(join(priv(), 'csv/dir.csv'), { recursive: true })
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    expect(run().status).toBe(0)
  })

  it('ヘッダのみの CSV は非ゼロ終了', () => {
    put('data/questions/private/csv/a.csv', HEADER)
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('データ行がありません')
  })

  it('出力先がフォルダなら、スタックトレースを出さず非ゼロ終了し一時ファイルを残さない', () => {
    mkdirSync(join(priv(), 'a.json'), { recursive: true })
    put('data/questions/private/csv/a.csv', GOOD('p-1'))
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('書き出しに失敗')
    expect(r.stderr).not.toContain('at ')
    expect(readdirSync(priv()).filter((n) => n.endsWith('.tmp'))).toEqual([])
  })
})
