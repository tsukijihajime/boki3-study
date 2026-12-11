import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findPrivateLeak, findPrivateContentLeak } from '../src/lib/distCheck'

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
  it('JSON.parse 内のエスケープ形式 \\"set\\":\\"private\\" も検出する', () => {
    const d = tmp()
    writeFileSync(join(d, 'e.js'), String.raw`JSON.parse("[{\"id\":\"x\",\"set\":\"private\"}]")`)
    expect(findPrivateLeak(d)).toEqual(['e.js'])
  })
  it('サブディレクトリも走査する', () => {
    const d = tmp()
    mkdirSync(join(d, 'assets'))
    writeFileSync(join(d, 'assets', 'c.js'), '{"set":"private"}')
    expect(findPrivateLeak(d)).toEqual(['assets/c.js'])
  })
})

describe('findPrivateContentLeak', () => {
  const TEXT = 'ZZ秘密の問題文ですよ'
  function privDir() {
    const p = tmp()
    writeFileSync(join(p, 'q.json'), JSON.stringify([{ id: 'p1', text: TEXT, explanation: 'ZZ秘密の解説ですよ' }]))
    return p
  }
  it('private の問題文が dist にあれば報告する', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), `x="${TEXT}"`)
    writeFileSync(join(d, 'b.js'), 'x="ok"')
    expect(findPrivateContentLeak(d, privDir())).toEqual(['a.js'])
  })
  it('解説の混入も報告する', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), 'ZZ秘密の解説ですよ')
    expect(findPrivateContentLeak(d, privDir())).toEqual(['a.js'])
  })
  it('含まれなければ空', () => {
    const d = tmp()
    writeFileSync(join(d, 'b.js'), 'x="ok"')
    expect(findPrivateContentLeak(d, privDir())).toEqual([])
  })
  it('private ディレクトリが無ければ空', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), `x="${TEXT}"`)
    expect(findPrivateContentLeak(d, join(tmpdir(), 'no-such-dir-zz'))).toEqual([])
  })
})

describe('findPrivateContentLeak（mock）', () => {
  const TEXT = 'ZZ架空の模試問題文です'
  function privDir() {
    const p = tmp()
    mkdirSync(join(p, 'mock'))
    writeFileSync(join(p, 'mock', 'm.json'), JSON.stringify({ id: 'm1', items: [{ no: 1, text: TEXT }, { no: 2, text: '短い' }] }))
    return p
  }
  it('mock の問題文が dist にあれば報告する', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), `x="${TEXT}"`)
    expect(findPrivateContentLeak(d, privDir())).toEqual(['a.js'])
  })
  it('含まれなければ空', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), 'x="clean"')
    expect(findPrivateContentLeak(d, privDir())).toEqual([])
  })
  it('8文字未満の text は needle にしない', () => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), 'x="短い"')
    expect(findPrivateContentLeak(d, privDir())).toEqual([])
  })
  it('壊れた mock JSON は無視する', () => {
    const p = tmp()
    mkdirSync(join(p, 'mock'))
    writeFileSync(join(p, 'mock', 'bad.json'), '{oops')
    const d = tmp()
    writeFileSync(join(d, 'a.js'), 'x=1')
    expect(findPrivateContentLeak(d, p)).toEqual([])
  })
  it('mock フォルダが無くても動く', () => {
    const d = tmp()
    expect(findPrivateContentLeak(d, tmp())).toEqual([])
  })
})

describe('findPrivateContentLeak（mock の title / id / 正解）', () => {
  function priv() {
    const p = tmp()
    mkdirSync(join(p, 'mock'))
    writeFileSync(
      join(p, 'mock', 'm.json'),
      JSON.stringify({
        id: 'fake-set-id-001',
        title: '架空の模試タイトルです',
        items: [
          {
            no: 1,
            text: '短い',
            answer: [
              { side: 'debit', account: '現金', amount: 123456 },
              { side: 'credit', account: '売上', amount: 500 },
            ],
          },
        ],
      }),
    )
    return p
  }
  const leak = (body: string) => {
    const d = tmp()
    writeFileSync(join(d, 'a.js'), body)
    return findPrivateContentLeak(d, priv())
  }
  it('title を検出する', () => expect(leak('x="架空の模試タイトルです"')).toEqual(['a.js']))
  it('id を検出する', () => expect(leak('x="fake-set-id-001"')).toEqual(['a.js']))
  it('科目+5桁以上の金額の連結を検出する', () => {
    expect(leak('x="現金123456"')).toEqual(['a.js'])
    expect(leak('x="現金123,456"')).toEqual(['a.js'])
  })
  it('科目名だけ・小さい金額は誤検知しない', () => {
    expect(leak('x="現金 売上500 現金"')).toEqual([])
  })
})
