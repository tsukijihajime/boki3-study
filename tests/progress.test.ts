import { describe, it, expect } from 'vitest';
import { createProgress, type Store } from '../src/lib/progress';

function fakeStore(): Store & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
}

describe('createProgress', () => {
  it('記録後に chapterStats が集計される', () => {
    const p = createProgress(fakeStore(), 'public');
    p.record('q1', 'ch1', true);
    p.record('q2', 'ch1', false);
    expect(p.chapterStats('ch1')).toEqual({ attempted: 2, correct: 1, rate: 0.5 });
  });

  it('試行 0 の章は rate 0', () => {
    const p = createProgress(fakeStore(), 'public');
    expect(p.chapterStats('none')).toEqual({ attempted: 0, correct: 0, rate: 0 });
  });

  it('不正解 → 正解で wrongQuestionIds から消える', () => {
    const p = createProgress(fakeStore(), 'public');
    p.record('q1', 'ch1', false);
    expect(p.wrongQuestionIds()).toEqual(['q1']);
    p.record('q1', 'ch1', true);
    expect(p.wrongQuestionIds()).toEqual([]);
  });

  it('solvedCount は 1 度でも正解した数', () => {
    const p = createProgress(fakeStore(), 'public');
    p.record('q1', 'ch1', true);
    p.record('q1', 'ch1', false);
    p.record('q2', 'ch1', false);
    expect(p.solvedCount(['q1', 'q2', 'q3'])).toBe(1);
  });

  it('永続化され再作成で復元される', () => {
    const s = fakeStore();
    createProgress(s, 'public').record('q1', 'ch1', true);
    expect(createProgress(s, 'public').chapterStats('ch1').correct).toBe(1);
  });

  it('public と private は互いに見えない', () => {
    const s = fakeStore();
    createProgress(s, 'public').record('q1', 'ch1', false);
    const priv = createProgress(s, 'private');
    expect(priv.chapterStats('ch1').attempted).toBe(0);
    expect(priv.wrongQuestionIds()).toEqual([]);
    expect(Object.keys(s.data)).toEqual(['boki3.progress.public']);
  });

  it('store が null でも例外なくメモリ内で動く', () => {
    const p = createProgress(null, 'public');
    expect(() => p.record('q1', 'ch1', true)).not.toThrow();
    expect(p.chapterStats('ch1').correct).toBe(1);
  });

  it('壊れた JSON は空の進捗として扱う', () => {
    const s: Store = { getItem: () => '{{', setItem: () => {} };
    const p = createProgress(s, 'public');
    expect(p.chapterStats('ch1').attempted).toBe(0);
    p.record('q1', 'ch1', false);
    expect(p.wrongQuestionIds()).toEqual(['q1']);
  });

  it('setItem が例外を投げてもメモリ内で動き続ける', () => {
    const s: Store = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    const p = createProgress(s, 'public');
    expect(() => p.record('q1', 'ch1', true)).not.toThrow();
    expect(p.chapterStats('ch1').correct).toBe(1);
  });

  it('getItem が例外を投げても動く', () => {
    const s: Store = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {},
    };
    expect(() => createProgress(s, 'public').wrongQuestionIds()).not.toThrow();
  });
});
