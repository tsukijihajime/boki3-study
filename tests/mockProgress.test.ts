import { describe, it, expect } from 'vitest'
import { createMockProgress } from '../src/lib/mockProgress'
import type { Store } from '../src/lib/progress'

function fakeStore(init: Record<string, string> = {}): Store & { data: Record<string, string> } {
  const data = { ...init }
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => {
      data[k] = v
    },
  }
}
const KEY = 'boki3.mock.private'

describe('createMockProgress', () => {
  it('未記録は null', () => {
    expect(createMockProgress(fakeStore()).get('m1')).toBeNull()
  })
  it('記録で attempts 加算、best は最大、lastPoints は直近', () => {
    const p = createMockProgress(fakeStore())
    p.record('m1', 10, 30)
    p.record('m1', 5, 15)
    expect(p.get('m1')).toEqual({ best: 30, attempts: 2, lastPoints: 15 })
  })
  it('永続化され再作成で読める', () => {
    const s = fakeStore()
    createMockProgress(s).record('m1', 15, 45)
    expect(createMockProgress(s).get('m1')).toEqual({ best: 45, attempts: 1, lastPoints: 45 })
    expect(s.data[KEY]).toBeTruthy()
  })
  it('store が null でもメモリ内で動く', () => {
    const p = createMockProgress(null)
    p.record('m1', 1, 3)
    expect(p.get('m1')?.attempts).toBe(1)
  })
  it('壊れた JSON・不正な型は無視', () => {
    expect(createMockProgress(fakeStore({ [KEY]: '{oops' })).get('m1')).toBeNull()
    expect(createMockProgress(fakeStore({ [KEY]: '[1]' })).get('m1')).toBeNull()
    expect(createMockProgress(fakeStore({ [KEY]: JSON.stringify({ m1: { best: 'x', attempts: 1, lastPoints: 1 } }) })).get('m1')).toBeNull()
  })
  it('保存失敗は握りつぶす', () => {
    const s: Store = { getItem: () => null, setItem: () => { throw new Error('quota') } }
    const p = createMockProgress(s)
    expect(() => p.record('m1', 1, 3)).not.toThrow()
    expect(p.get('m1')?.best).toBe(3)
  })
})
