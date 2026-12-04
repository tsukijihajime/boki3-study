import { describe, it, expect } from 'vitest';
import { completionPercent, summarizeSteps, summarizeChapters, wrongQuestions, STEP_TITLES } from '../src/lib/summary';

const chapters = [
  { chapter: 'a', title: 'A章', step: 1, order: 1, link: '/steps/step1/a' },
  { chapter: 'b', title: 'B章', step: 1, order: 2, link: '/steps/step1/b' },
  { chapter: 'c', title: 'C章', step: 2, order: 1, link: '/steps/step2/c' },
];
const qs = [
  { id: 'q1', chapter: 'a', text: 'T1' },
  { id: 'q2', chapter: 'a', text: 'T2' },
  { id: 'q3', chapter: 'c', text: 'T3' },
  { id: 'q4', chapter: 'zzz', text: 'T4' },
];
const solvedOf = (done: string[]) => (ids: string[]) => ids.filter((i) => done.includes(i)).length;

describe('completionPercent', () => {
  it('分母 0 は 0%', () => expect(completionPercent(0, 0)).toBe(0));
  it('途中は切り捨て', () => expect(completionPercent(1, 3)).toBe(33));
  it('199/200 は 99%（全問解くまで 100% にしない）', () => expect(completionPercent(199, 200)).toBe(99));
  it('200/200 は 100%', () => expect(completionPercent(200, 200)).toBe(100));
  it('1/300 は 0%', () => expect(completionPercent(1, 300)).toBe(0));
  it('全問は 100%', () => expect(completionPercent(2, 2)).toBe(100));
  it('不正値は 0..100 に丸める', () => {
    expect(completionPercent(5, 2)).toBe(100);
    expect(completionPercent(-1, 2)).toBe(0);
    expect(completionPercent(NaN, 2)).toBe(0);
  });
});

describe('summarizeSteps', () => {
  it('常にステップ 1〜4 を返し、章なしは空・0%', () => {
    const r = summarizeSteps([], [], solvedOf([]));
    expect(r.map((s) => s.step)).toEqual([1, 2, 3, 4]);
    expect(r.map((s) => s.title)).toEqual(Object.values(STEP_TITLES));
    expect(r.every((s) => s.chapterCount === 0 && s.percent === 0 && s.total === 0)).toBe(true);
  });
  it('章数・解いた数・完了率を集計し、章に属さない問題は無視', () => {
    const r = summarizeSteps(chapters, qs, solvedOf(['q1', 'q3', 'q4']));
    expect(r[0]).toMatchObject({ chapterCount: 2, total: 2, solved: 1, percent: 50 });
    expect(r[1]).toMatchObject({ chapterCount: 1, total: 1, solved: 1, percent: 100 });
    expect(r[2]).toMatchObject({ chapterCount: 0, percent: 0 });
  });
  it('問題が 0 件の章だけのステップは 0%', () => {
    const r = summarizeSteps([chapters[1]], qs, solvedOf(['q1']));
    expect(r[0]).toMatchObject({ chapterCount: 1, total: 0, percent: 0 });
  });
  it('範囲外のステップの章は無視', () => {
    const r = summarizeSteps([{ ...chapters[0], step: 9 }], qs, solvedOf([]));
    expect(r.reduce((n, s) => n + s.chapterCount, 0)).toBe(0);
  });
});

describe('summarizeChapters', () => {
  const stats = (c: string) => (c === 'a' ? { attempted: 2, correct: 1, rate: 0.5 } : { attempted: 0, correct: 0, rate: 0 });
  it('既知の章を順に返し、未知の章 ID も末尾に追加', () => {
    const r = summarizeChapters(chapters, qs, stats);
    expect(r.map((x) => x.chapter)).toEqual(['a', 'b', 'c', 'zzz']);
    expect(r[0]).toMatchObject({ title: 'A章', attempted: 2, ratePercent: 50, known: true });
    expect(r[1]).toMatchObject({ attempted: 0, ratePercent: 0 });
    expect(r[3]).toMatchObject({ title: 'zzz', known: false });
  });
  it('章ごとの問題数 total を返す（問題0問の章は 0）', () => {
    const r = summarizeChapters(chapters, qs, stats);
    expect(r.map((x) => x.total)).toEqual([2, 0, 1, 1]);
  });
  it('問題も章も無ければ空', () => expect(summarizeChapters([], [], stats)).toEqual([]));
});

describe('wrongQuestions', () => {
  it('問題集に存在する ID のみ、章名付きで返す', () => {
    const r = wrongQuestions(['q2', 'q4', 'gone'], qs, chapters);
    expect(r.map((x) => x.id)).toEqual(['q2', 'q4']);
    expect(r[0].chapterTitle).toBe('A章');
    expect(r[1].chapterTitle).toBe('zzz');
  });
});
