import { describe, it, expect } from 'vitest'
import { CsvParseError, csvToQuestions, parseCsv } from '../src/lib/importCsv'
import { checkChapters } from '../src/lib/schema'

const H = ['id', 'chapter', 'text', 'side', 'account', 'amount', 'explanation', 'reviewed']
const row = (...c: string[]) => c
const errorsOf = (rows: string[][]) => csvToQuestions(rows, 'x.csv').errors.join('\n')
const LONG = '次の取引を仕訳しなさい。商品を掛けで販売し、代金は後日受け取る約束であった。'

describe('parseCsv 引用符', () => {
  it('引用符が閉じていなければ CsvParseError（行番号のみで内容は出さない）', () => {
    expect(() => parseCsv('a,b\n1,"秘密の長い文章\nつづき')).toThrow(CsvParseError)
    try {
      parseCsv('a,b\n1,"秘密の長い文章')
    } catch (e) {
      expect((e as Error).message).toContain('行 2 付近')
      expect((e as Error).message).not.toContain('秘密')
    }
  })
})

describe('エラーに問題文・解説の内容を出さない', () => {
  it('ヘッダ無し（1行目がデータ）', () => {
    const { errors } = csvToQuestions(
      [['q1', 'step1-ch2', LONG, '借方', '仕入', '100', LONG], ['q1', '', '', '貸方', '現金', '100', '']],
      'x.csv',
    )
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('ヘッダ行が無い可能性')
    expect(errors.join('')).not.toContain('次の取引')
  })

  it('列ずれ（問題文が各列・列数超過・ヘッダに入る）', () => {
    const base = ['a', 'step1-ch2', 'T', '借方', '仕入', '100', 'E', '']
    const withAt = (i: number) => base.map((v, k) => (k === i ? LONG : v))
    const all = [
      csvToQuestions([H, withAt(0)], 'x.csv').errors,
      csvToQuestions([H, withAt(3)], 'x.csv').errors,
      csvToQuestions([H, withAt(4)], 'x.csv').errors,
      csvToQuestions([H, withAt(5)], 'x.csv').errors,
      csvToQuestions([H, withAt(7)], 'x.csv').errors,
      csvToQuestions([H, [...base, LONG]], 'x.csv').errors,
      csvToQuestions([[...H.slice(0, 7), LONG], row('a')], 'x.csv').errors,
    ]
    for (const errs of all) {
      expect(errs.length).toBeGreaterThan(0)
      expect(errs.join('\n')).not.toContain('次の取引')
    }
    expect(all[2].join('')).toContain('(長すぎるため非表示)')
  })

  it('chapter に問題文が入っても checkChapters のメッセージに出ない', () => {
    const { questions } = csvToQuestions(
      [H, row('a', LONG, 'T', '借方', '仕入', '100', 'E', ''), row('a', '', '', '貸方', '現金', '100', '', '')],
      'x.csv',
    )
    const e = checkChapters([{ file: 'x.csv', data: questions }], new Set(['step1-ch2']))
    expect(e).toHaveLength(1)
    expect(e[0]).toContain('(長すぎるため非表示)')
    expect(e[0]).not.toContain('次の取引')
  })
})

describe('金額・reviewed・列数・id の検証', () => {
  const run = (amount: string, reviewed = '') =>
    csvToQuestions(
      [H, row('a', 'step1-ch2', 'T', '借方', '現金', amount, 'E', reviewed), row('a', '', '', '貸方', '売上', amount, '', '')],
      'x.csv',
    )
  it('カンマ位置が不正な金額を拒否し、正しい表記は受理する', () => {
    for (const bad of ['1,00', '12,34,567', ',100', '1,0000']) expect(run(bad).errors.length, bad).toBeGreaterThan(0)
    for (const good of ['1,000', '1,000,000', '¥12,345', '１，０００円', '999']) expect(run(good).errors, good).toEqual([])
  })
  it('reviewed は true系/false系以外をエラーにする', () => {
    for (const bad of ['yes', '2', 'はい']) expect(run('10', bad).errors.join(''), bad).toContain('列 reviewed')
    for (const good of ['true', 'TRUE', '1', 'false', 'FALSE', '0', '']) expect(run('10', good).errors, good).toEqual([])
  })
  it('同一 id の reviewed は OR になる', () => {
    const { questions } = csvToQuestions(
      [H, row('a', 'step1-ch2', 'T', '借方', '現金', '10', 'E', 'false'), row('a', '', '', '貸方', '売上', '10', '', 'true')],
      'x.csv',
    )
    expect(questions[0].reviewed).toBe(true)
  })
  it('ヘッダより列数が多い行はエラー（末尾の空セルは許容）', () => {
    expect(errorsOf([H, [...row('e', 'step1-ch2', 'T', '借方', '仕入', '1', 'E', ''), 'x']])).toContain('列数が多い')
    const okRows = [
      [...row('e', 'step1-ch2', 'T', '借方', '現金', '1', 'E', ''), ''],
      [...row('e', '', '', '貸方', '売上', '1', '', ''), ''],
    ]
    expect(csvToQuestions([H, ...okRows], 'x.csv').errors).toEqual([])
  })
  it('id は NFKC 正規化され、長すぎる id は拒否する', () => {
    const { questions } = csvToQuestions(
      [H, row('Ａ１', 'step1-ch2', 'T', '借方', '現金', '10', 'E', ''), row('A1', '', '', '貸方', '売上', '10', '', '')],
      'x.csv',
    )
    expect(questions.map((q) => q.id)).toEqual(['A1'])
    expect(errorsOf([H, row('x'.repeat(21), 'step1-ch2', 'T', '借方', '現金', '1', 'E', '')])).toContain('id が 20 文字を超えている')
  })
})
