import { describe, it, expect } from 'vitest'
import { validateMockSets, gradeMockItem, scoreMock, rowsFor, MOCK_KEYS, type MockSet, type MockItem } from '../src/lib/mock'

// 完全に架空のテストデータ
const CHOICES = ['現金', '売掛金', '買掛金', '売上', '仕入', '備品'].map((account, i) => ({ key: MOCK_KEYS[i], account }))

function item(no: number): MockItem {
  return {
    no,
    text: `架空の取引${no}を仕訳する`,
    choices: CHOICES.map((c) => ({ ...c })),
    answer: [
      { side: 'debit', account: '現金', amount: 1000 },
      { side: 'credit', account: '売上', amount: 1000 },
    ],
  }
}

function set(over: Partial<MockSet> = {}): MockSet {
  return { id: 'm1', title: '架空第1回', source: '架空', answerSource: 'TAC', reviewed: true, items: [item(1), item(2)], ...over }
}

const run = (data: unknown, file = 'mock/a.json') => validateMockSets([{ file, data }])

describe('validateMockSets', () => {
  it('正常なら空', () => {
    expect(run(set())).toEqual([])
  })
  it('配列やオブジェクトでないものはエラー', () => {
    expect(run([])).toHaveLength(1)
    expect(run(null)).toHaveLength(1)
  })
  it('id/title/source が空ならエラー', () => {
    expect(run(set({ id: '' }))).not.toEqual([])
    expect(run(set({ title: '' }))).not.toEqual([])
    expect(run(set({ source: '' }))).not.toEqual([])
  })
  it('answerSource・reviewed の不正', () => {
    expect(run({ ...set(), answerSource: 'x' })).not.toEqual([])
    expect(run({ ...set(), reviewed: 'yes' })).not.toEqual([])
    expect(run(set({ answerSource: 'self-solved' }))).toEqual([])
  })
  it('items が空・非配列', () => {
    expect(run(set({ items: [] }))).not.toEqual([])
    expect(run({ ...set(), items: 'x' })).not.toEqual([])
  })
  it('no が連番でない', () => {
    const e = run(set({ items: [item(1), item(3)] }))
    expect(e.some((m) => m.includes('no=3'))).toBe(true)
  })
  it('text が空', () => {
    const it2 = { ...item(1), text: '' }
    expect(run(set({ items: [it2] })).some((m) => m.startsWith('mock/a.json no=1:'))).toBe(true)
  })
  it('choices が6個でない / key 不一致 / 科目重複 / 科目空', () => {
    expect(run(set({ items: [{ ...item(1), choices: CHOICES.slice(0, 5) }] }))).not.toEqual([])
    const swapped = [CHOICES[1], CHOICES[0], ...CHOICES.slice(2)].map((c, i) => ({ ...c, key: i === 0 ? 'イ' : i === 1 ? 'ア' : c.key }))
    expect(run(set({ items: [{ ...item(1), choices: swapped }] }))).not.toEqual([])
    const dup = CHOICES.map((c, i) => (i === 5 ? { ...c, account: '現金' } : c))
    expect(run(set({ items: [{ ...item(1), choices: dup }] }))).not.toEqual([])
    const empty = CHOICES.map((c, i) => (i === 5 ? { ...c, account: '' } : c))
    expect(run(set({ items: [{ ...item(1), choices: empty }] }))).not.toEqual([])
  })
  it('answer が空', () => {
    expect(run(set({ items: [{ ...item(1), answer: [] }] }))).not.toEqual([])
  })
  it('answer の科目が choices にない', () => {
    const it1 = { ...item(1), answer: [{ side: 'debit', account: '土地', amount: 5 }, { side: 'credit', account: '売上', amount: 5 }] }
    expect(run(set({ items: [it1 as MockItem] }))).not.toEqual([])
  })
  it('side 不正・amount 不正', () => {
    const bad = { ...item(1), answer: [{ side: 'left', account: '現金', amount: 1 }] }
    expect(run(set({ items: [bad as unknown as MockItem] }))).not.toEqual([])
    for (const amount of [0, -1, 1.5, '100', Number.MAX_SAFE_INTEGER + 2]) {
      const a = { ...item(1), answer: [{ side: 'debit', account: '現金', amount }, { side: 'credit', account: '売上', amount: 1 }] }
      expect(run(set({ items: [a as unknown as MockItem] })), String(amount)).not.toEqual([])
    }
  })
  it('借貸不一致', () => {
    const a = { ...item(1), answer: [{ side: 'debit', account: '現金', amount: 10 }, { side: 'credit', account: '売上', amount: 9 }] }
    expect(run(set({ items: [a as MockItem] })).some((m) => m.includes('不一致'))).toBe(true)
  })
  it('同側同科目の重複行', () => {
    const a = {
      ...item(1),
      answer: [
        { side: 'debit', account: '現金', amount: 5 },
        { side: 'debit', account: '現金', amount: 5 },
        { side: 'credit', account: '売上', amount: 10 },
      ],
    }
    expect(run(set({ items: [a as MockItem] })).some((m) => m.includes('重複') || m.includes('複数'))).toBe(true)
  })
  it('セット id の重複はファイルをまたいで検出', () => {
    const e = validateMockSets([
      { file: 'a.json', data: set() },
      { file: 'b.json', data: set() },
    ])
    expect(e.some((m) => m.includes('id 重複'))).toBe(true)
  })
  it('エラーメッセージに問題文を埋め込まない', () => {
    const SECRET = 'ひみつの本文はとても長い文字列XYZ'
    const bad = { ...item(1), text: SECRET, choices: CHOICES.slice(0, 5), answer: [{ side: 'debit', account: SECRET, amount: 0 }] }
    const data = set({ items: [bad as MockItem], id: SECRET })
    const e = run({ ...data, answerSource: SECRET })
    expect(e.length).toBeGreaterThan(0)
    expect(e.join('\n')).not.toContain(SECRET)
  })
  it('長い不正 account / key は伏せる', () => {
    const long = 'あ'.repeat(30)
    const ch = CHOICES.map((c, i) => (i === 0 ? { key: long, account: long } : c))
    const e = run(set({ items: [{ ...item(1), choices: ch }] }))
    expect(e.length).toBeGreaterThan(0)
    expect(e.join('\n')).not.toContain(long)
  })
})

describe('gradeMockItem', () => {
  const it1 = item(1)
  it('正解（行順不問）', () => {
    expect(gradeMockItem(it1, [{ side: 'credit', key: 'エ', amount: 1000 }, { side: 'debit', key: 'ア', amount: 1000 }]).correct).toBe(true)
  })
  it('同側同科目は合算', () => {
    expect(gradeMockItem(it1, [
      { side: 'debit', key: 'ア', amount: 400 },
      { side: 'debit', key: 'ア', amount: 600 },
      { side: 'credit', key: 'エ', amount: 1000 },
    ]).correct).toBe(true)
  })
  it('金額違い・科目違い・側違いは不正解', () => {
    expect(gradeMockItem(it1, [{ side: 'debit', key: 'ア', amount: 999 }, { side: 'credit', key: 'エ', amount: 1000 }]).correct).toBe(false)
    expect(gradeMockItem(it1, [{ side: 'debit', key: 'イ', amount: 1000 }, { side: 'credit', key: 'エ', amount: 1000 }]).correct).toBe(false)
    expect(gradeMockItem(it1, [{ side: 'credit', key: 'ア', amount: 1000 }, { side: 'debit', key: 'エ', amount: 1000 }]).correct).toBe(false)
  })
  it('未知の key は不正解', () => {
    expect(gradeMockItem(it1, [{ side: 'debit', key: 'キ', amount: 1000 }, { side: 'credit', key: 'エ', amount: 1000 }]).correct).toBe(false)
  })
  it('空入力は不正解', () => {
    expect(gradeMockItem(it1, []).correct).toBe(false)
  })
})

describe('scoreMock', () => {
  it('集計', () => {
    expect(scoreMock([true, false, true])).toEqual({ correct: 2, points: 6, max: 9, percent: 66 })
  })
  it('空は 0', () => {
    expect(scoreMock([])).toEqual({ correct: 0, points: 0, max: 0, percent: 0 })
  })
  it('全問正解は 100', () => {
    expect(scoreMock(Array(15).fill(true))).toEqual({ correct: 15, points: 45, max: 45, percent: 100 })
  })
})

describe('rowsFor', () => {
  const mk = (sides: ('debit' | 'credit')[]): MockItem => ({
    ...item(1),
    answer: sides.map((side, i) => ({ side, account: CHOICES[i].account, amount: 100 })),
  })
  it('通常は借方・貸方とも 3 行', () => {
    expect(rowsFor(item(1))).toEqual({ debit: 3, credit: 3 })
  })
  it('貸方 4 科目の問は貸方 4 行になる', () => {
    expect(rowsFor(mk(['debit', 'credit', 'credit', 'credit', 'credit']))).toEqual({ debit: 3, credit: 4 })
  })
  it('借方 5 科目の問は借方 5 行になる', () => {
    expect(rowsFor(mk(['debit', 'debit', 'debit', 'debit', 'debit', 'credit']))).toEqual({ debit: 5, credit: 3 })
  })
  it('正解を満たす入力が行数内に収まる', () => {
    const it4 = mk(['debit', 'credit', 'credit', 'credit', 'credit'])
    const n = rowsFor(it4)
    expect(it4.answer.filter((l) => l.side === 'credit').length).toBeLessThanOrEqual(n.credit)
    expect(it4.answer.filter((l) => l.side === 'debit').length).toBeLessThanOrEqual(n.debit)
  })
})
