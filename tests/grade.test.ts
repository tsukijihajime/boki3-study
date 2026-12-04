import { describe, it, expect } from 'vitest'
import { parseAmount, gradeJournal } from '../src/lib/grade'
import type { JournalLine } from '../src/lib/schema'

const d = (account: string, amount: number): JournalLine => ({ side: 'debit', account, amount })
const c = (account: string, amount: number): JournalLine => ({ side: 'credit', account, amount })

describe('parseAmount', () => {
  it('全角数字とカンマを解釈する', () => {
    expect(parseAmount('１,２００')).toBe(1200)
    expect(parseAmount('１，２００')).toBe(1200)
    expect(parseAmount('1,200')).toBe(1200)
  })
  it('半角数字と前後空白', () => {
    expect(parseAmount('1200')).toBe(1200)
    expect(parseAmount('  500 ')).toBe(500)
    expect(parseAmount('　３００　')).toBe(300)
  })
  it('空・0・負数・小数・数字以外は null', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('   ')).toBeNull()
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('-5')).toBeNull()
    expect(parseAmount('1.5')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('12a')).toBeNull()
  })
})

describe('gradeJournal', () => {
  const answer = [d('現金', 1000), c('売上', 1000)]

  it('完全一致は正解', () => {
    expect(gradeJournal(answer, [d('現金', 1000), c('売上', 1000)]).correct).toBe(true)
  })
  it('行順を逆にしても正解', () => {
    expect(gradeJournal(answer, [c('売上', 1000), d('現金', 1000)]).correct).toBe(true)
  })
  it('金額違いは不正解', () => {
    expect(gradeJournal(answer, [d('現金', 900), c('売上', 900)]).correct).toBe(false)
  })
  it('科目違いは不正解', () => {
    expect(gradeJournal(answer, [d('現金', 1000), c('受取手数料', 1000)]).correct).toBe(false)
  })
  it('借方・貸方が逆は不正解', () => {
    expect(gradeJournal(answer, [c('現金', 1000), d('売上', 1000)]).correct).toBe(false)
  })
  it('行の不足は不正解', () => {
    expect(gradeJournal(answer, [d('現金', 1000)]).correct).toBe(false)
    expect(gradeJournal(answer, []).correct).toBe(false)
  })
  it('行の余りは不正解', () => {
    expect(gradeJournal(answer, [d('現金', 1000), c('売上', 1000), c('売上', 1000)]).correct).toBe(false)
  })
  it('同側同科目の分割入力は不正解', () => {
    expect(gradeJournal(answer, [d('現金', 500), d('現金', 500), c('売上', 1000)]).correct).toBe(false)
  })
  it('複数行の正解を順不同で入力すると正解', () => {
    const ans = [d('現金', 600), d('売掛金', 400), c('売上', 1000)]
    expect(gradeJournal(ans, [c('売上', 1000), d('売掛金', 400), d('現金', 600)]).correct).toBe(true)
    expect(gradeJournal(ans, [d('売掛金', 400), c('売上', 1000), d('現金', 600)]).correct).toBe(true)
  })
  it('入力・正解を破壊しない', () => {
    const input = [c('売上', 1000), d('現金', 1000)]
    gradeJournal(answer, input)
    expect(input[0]).toEqual(c('売上', 1000))
    expect(answer[0]).toEqual(d('現金', 1000))
  })
})
