import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findPrivateLeak } from '../scripts/check-dist'

function tmp() {
  return mkdtempSync(join(tmpdir(), 'dist-'))
}

describe('findPrivateLeak', () => {
  it('private 印を含むファイルだけ返す', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), 'x={"set":"private",id:1}')
    writeFileSync(join(d, 'b.js'), 'x={"set":"public"}')
    expect(findPrivateLeak(d)).toEqual(['a.js'])
  })
  it('混入なしなら空配列', () => {
    const d = tmp()
    writeFileSync(join(d, 'b.js'), 'x={"set":"public"}')
    expect(findPrivateLeak(d)).toEqual([])
  })
  it('空白・引用符・キー無引用の変種も検出する', () => {
    for (const s of ['{"set": "private"}', '{set:"private"}', "{set:'private'}", '{set : `private`}', '{"set":\n"private"}']) {
      const d = tmp()
      writeFileSync(join(d, 'c.js'), s)
      expect(findPrivateLeak(d), s).toEqual(['c.js'])
    }
  })
  it('サブディレクトリも走査する', () => {
    const d = tmp()
    mkdirSync(join(d, 'assets'))
    writeFileSync(join(d, 'assets', 'c.js'), '{"set":"private"}')
    expect(findPrivateLeak(d)).toEqual(['assets/c.js'])
  })
})
