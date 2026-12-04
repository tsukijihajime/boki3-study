import { describe, it, expect } from 'vitest'
import { validateQuestions } from '../src/lib/schema'

const q = (overrides: Record<string, unknown> = {}) => ({
  id: 'q-001',
  set: 'public',
  chapter: '現金預金',
  type: 'journal',
  text: '商品1,000円を現金で仕入れた。',
  answer: [
    { side: 'debit', account: '仕入', amount: 1000 },
    { side: 'credit', account: '現金', amount: 1000 },
  ],
  explanation: '仕入は費用の発生で借方、現金は資産の減少で貸方。',
  reviewed: true,
  ...overrides,
})

const run = (data: unknown, file = 'a.json') => validateQuestions([{ file, data }])

describe('validateQuestions', () => {
  it('正しい問題はエラーなし', () => {
    expect(run([q()])).toEqual([])
  })

  it('借方と貸方の合計不一致を検出する', () => {
    const errors = run([
      q({
        answer: [
          { side: 'debit', account: '仕入', amount: 1000 },
          { side: 'credit', account: '現金', amount: 900 },
        ],
      }),
    ])
    expect(errors.length).toBeGreaterThanOrEqual(1)
    expect(errors[0]).toContain('借方')
    expect(errors[0]).toContain('貸方')
    expect(errors[0]).toContain('q-001')
  })

  it('リスト外の科目はエラー', () => {
    const errors = run([
      q({
        answer: [
          { side: 'debit', account: '仕入', amount: 1000 },
          { side: 'credit', account: '現金X', amount: 1000 },
        ],
      }),
    ])
    expect(errors.length).toBeGreaterThanOrEqual(1)
    expect(errors.join('\n')).toContain('現金X')
  })

  it.each([0, -1, 1.5])('amount が %s はエラー', (amount) => {
    const errors = run([
      q({
        answer: [
          { side: 'debit', account: '仕入', amount },
          { side: 'credit', account: '現金', amount },
        ],
      }),
    ])
    expect(errors.length).toBeGreaterThanOrEqual(1)
  })

  it('複数ファイルで id が重複するとエラー（両ファイル名を含む）', () => {
    const errors = validateQuestions([
      { file: 'a.json', data: [q()] },
      { file: 'b.json', data: [q()] },
    ])
    const dup = errors.find((e) => e.includes('重複'))
    expect(dup).toBeDefined()
    expect(dup).toContain('a.json')
    expect(dup).toContain('b.json')
  })

  it('reviewed 欠落はエラー', () => {
    const { reviewed: _r, ...rest } = q()
    expect(run([rest]).length).toBeGreaterThanOrEqual(1)
  })

  it('未知の type はエラー', () => {
    expect(run([q({ type: 'unknown' })]).length).toBeGreaterThanOrEqual(1)
  })

  it('同じ科目が借方に 2 行あるとエラー', () => {
    const errors = run([
      q({
        answer: [
          { side: 'debit', account: '仕入', amount: 600 },
          { side: 'debit', account: '仕入', amount: 400 },
          { side: 'credit', account: '現金', amount: 1000 },
        ],
      }),
    ])
    expect(errors.length).toBeGreaterThanOrEqual(1)
    expect(errors.join('\n')).toContain('仕入')
  })
})
