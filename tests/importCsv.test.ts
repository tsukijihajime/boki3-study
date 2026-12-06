import { describe, it, expect } from 'vitest'
import { csvToQuestions, parseCsv } from '../src/lib/importCsv'

describe('parseCsv', () => {
  it('単純な行とカンマを分割する', () => {
    expect(parseCsv('a,b,c\n1,2,3\n')).toEqual([['a', 'b', 'c'], ['1', '2', '3']])
  })
  it('引用符内のカンマ・改行・"" を扱う', () => {
    expect(parseCsv('a,"x,y","l1\nl2","he said ""hi"""\n')).toEqual([['a', 'x,y', 'l1\nl2', 'he said "hi"']])
  })
  it('BOM を除去する', () => {
    expect(parseCsv('﻿id,text\n1,a')).toEqual([['id', 'text'], ['1', 'a']])
  })
  it('CRLF と LF の両方に対応し、末尾改行なしでも最終行を拾う', () => {
    expect(parseCsv('a,b\r\n1,2\r\n3,4')).toEqual([['a', 'b'], ['1', '2'], ['3', '4']])
  })
  it('空セルを保持する', () => {
    expect(parseCsv('a,,c\n')).toEqual([['a', '', 'c']])
  })
})

const H = ['id', 'chapter', 'text', 'side', 'account', 'amount', 'explanation', 'reviewed']
const row = (...c: string[]) => c

describe('csvToQuestions 正常系', () => {
  it('複数行の仕訳を1問にまとめ、複数問を出力する', () => {
    const { questions, errors } = csvToQuestions(
      [
        H,
        row('t-1', 'step1-ch2', '架空: 仕入れ', '借方', '仕入', '1,000', '解説A', 'true'),
        row('t-1', '', '', '貸方', '現金', '¥600', '', ''),
        row('t-1', '', '', '貸方', '買掛金', '400円', '', ''),
        row('t-2', 'step1-ch2', '架空: 現金売上', 'debit', '現金', '５００', '解説B', ''),
        row('t-2', '', '', 'credit', '売上', '500', '', ''),
      ],
      'x.csv',
    )
    expect(errors).toEqual([])
    expect(questions).toHaveLength(2)
    expect(questions[0]).toMatchObject({
      id: 't-1',
      set: 'private',
      type: 'journal',
      chapter: 'step1-ch2',
      text: '架空: 仕入れ',
      explanation: '解説A',
      reviewed: true,
    })
    expect(questions[0].answer).toEqual([
      { side: 'debit', account: '仕入', amount: 1000 },
      { side: 'credit', account: '現金', amount: 600 },
      { side: 'credit', account: '買掛金', amount: 400 },
    ])
    expect(questions[1].reviewed).toBe(false)
    expect(questions[1].answer[0].amount).toBe(500)
  })

  it('reviewed 列がなくても false になり、行が連続していなくても同一 id をまとめる', () => {
    const { questions, errors } = csvToQuestions(
      [
        H.slice(0, 7),
        row('a', 'step1-ch2', 'T1', '借方', '現金', '10', 'E1'),
        row('b', 'step1-ch2', 'T2', '借方', '現金', '20', 'E2'),
        row('a', '', '', '貸方', '売上', '10', ''),
        row('b', '', '', '貸方', '売上', '20', ''),
      ],
      'x.csv',
    )
    expect(errors).toEqual([])
    expect(questions.map((q) => [q.id, q.answer.length, q.reviewed])).toEqual([['a', 2, false], ['b', 2, false]])
  })
})

const errorsOf = (rows: string[][]) => csvToQuestions(rows, 'x.csv').errors.join('\n')
const ok = (side: string, account: string, amount: string) => row('e', 'step1-ch2', 'T', side, account, amount, 'E', '')

describe('csvToQuestions エラー', () => {
  it('未知の勘定科目は候補つきで報告する', () => {
    const e = errorsOf([H, ok('借方', '現金預', '100'), row('e', '', '', '貸方', '売上', '100', '', '')])
    expect(e).toContain('src/lib/accounts.ts に追加が必要か、表記ゆれの可能性')
    expect(e).toContain('候補: 現金')
    expect(e).toContain('x.csv 行2 e')
  })
  it('近い候補がなければ候補を示さない', () => {
    const e = errorsOf([H, ok('借方', 'ぜんぜん別物の科目', '100'), row('e', '', '', '貸方', '売上', '100', '', '')])
    expect(e).toContain('勘定科目がリスト外')
    expect(e).not.toContain('候補:')
  })
  it('借方と貸方の不一致を既存規則で検出する', () => {
    const e = errorsOf([H, ok('借方', '仕入', '100'), row('e', '', '', '貸方', '現金', '90', '', '')])
    expect(e).toContain('不一致')
  })
  it('amount が不正（0・負・小数・非数・空）', () => {
    for (const bad of ['0', '-5', '1.5', 'abc', '']) {
      const e = errorsOf([H, ok('借方', '仕入', bad), row('e', '', '', '貸方', '現金', '100', '', '')])
      expect(e, bad).toContain('amount')
    }
  })
  it('side が不正', () => {
    const e = errorsOf([H, ok('左', '仕入', '100'), row('e', '', '', '貸方', '現金', '100', '', '')])
    expect(e).toContain('列 side・行 2 の値が不正')
  })
  it('同一 id 内で text が食い違うとエラーにし、内容は出力しない', () => {
    const e = errorsOf([
      H,
      row('e', 'step1-ch2', '秘密の問題文その1', '借方', '仕入', '100', 'E', ''),
      row('e', '', '秘密の問題文その2', '貸方', '現金', '100', '', ''),
    ])
    expect(e).toContain('text が同じ id の行と一致しない')
    expect(e).not.toContain('秘密')
  })
  it('同側に同じ科目が複数行あると既存規則で検出する', () => {
    const e = errorsOf([
      H,
      ok('借方', '仕入', '60'),
      row('e', '', '', '借方', '仕入', '40', '', ''),
      row('e', '', '', '貸方', '現金', '100', '', ''),
    ])
    expect(e).toContain('同じ科目が借方に複数行ある')
  })
  it('必須列の欠落・未知の列・text/explanation 空を検出する', () => {
    expect(errorsOf([['id', 'chapter'], ['a', 'b']])).toContain('必須の列がない: text')
    expect(errorsOf([[...H, 'reviewd'], [...ok('借方', '仕入', '1'), '']])).toContain('未知の列（左から 9 番目）')
    const e = errorsOf([
      H,
      row('e', 'step1-ch2', '', '借方', '仕入', '100', '', ''),
      row('e', '', '', '貸方', '現金', '100', '', ''),
    ])
    expect(e).toContain('text が空')
    expect(e).toContain('explanation が空')
  })
  it('空の CSV を検出する', () => {
    expect(csvToQuestions([], 'x.csv').errors).toHaveLength(1)
  })
})
