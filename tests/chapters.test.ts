import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listChapters } from '../src/lib/chapters'

let dir: string

function put(rel: string, front: string) {
  const full = join(dir, rel)
  mkdirSync(join(full, '..'), { recursive: true })
  writeFileSync(full, `---\n${front}\n---\n\n本文\n`, 'utf8')
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'chapters-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('listChapters', () => {
  it('step→order 昇順で返す（作成順に依存しない）', () => {
    put('step2/b.md', 'chapter: c2\ntitle: 第二\norder: 1')
    put('step1/z.md', 'chapter: c1b\ntitle: 一の二\norder: 2')
    put('step1/a.md', 'chapter: c1a\ntitle: 一の一\norder: 1')
    const r = listChapters(dir)
    expect(r.map((c) => c.chapter)).toEqual(['c1a', 'c1b', 'c2'])
    expect(r[0]).toEqual({
      chapter: 'c1a', title: '一の一', step: 1, order: 1, link: '/steps/step1/a',
    })
    expect(r[2].step).toBe(2)
  })

  it('chapter 欠落でファイル名を示して例外', () => {
    put('step1/broken.md', 'title: x\norder: 1')
    expect(() => listChapters(dir)).toThrow(/broken\.md/)
  })

  it('chapter 重複で例外', () => {
    put('step1/a.md', 'chapter: dup\ntitle: A\norder: 1')
    put('step2/b.md', 'chapter: dup\ntitle: B\norder: 1')
    expect(() => listChapters(dir)).toThrow(/dup/)
  })

  it('存在しない・空のディレクトリは空配列', () => {
    expect(listChapters(join(dir, 'nope'))).toEqual([])
    expect(listChapters(dir)).toEqual([])
  })
})
