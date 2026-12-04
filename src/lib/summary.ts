// 進捗画面用の純粋な集計関数。DOM・localStorage には触れない。
type ChapterLike = { chapter: string; title: string; step: number; link: string }
type QuestionLike = { id: string; chapter: string; text: string }
type Stats = { attempted: number; correct: number; rate: number }

export const STEP_TITLES: Record<number, string> = {
  1: '基礎',
  2: '取引の仕訳',
  3: '帳簿・決算',
  4: '総合演習',
}

/** 完了率(%)。切り捨て（100% は全問達成時のみ）。分母 0・不正値は 0、上限 100。 */
export function completionPercent(solved: number, total: number): number {
  if (!Number.isFinite(solved) || !Number.isFinite(total) || total <= 0) return 0
  return Math.min(100, Math.max(0, Math.floor((solved / total) * 100)))
}

/** ステップ 1〜4 を常に返す。完了率は「1 度でも正解した問題数 / 問題数」。 */
export function summarizeSteps(
  chapters: ChapterLike[],
  questions: QuestionLike[],
  solvedCount: (ids: string[]) => number,
) {
  return Object.entries(STEP_TITLES).map(([key, title]) => {
    const step = Number(key)
    const own = chapters.filter((c) => c.step === step)
    const names = new Set(own.map((c) => c.chapter))
    const ids = questions.filter((q) => names.has(q.chapter)).map((q) => q.id)
    const solved = solvedCount(ids)
    return {
      step,
      title,
      chapterCount: own.length,
      chapters: own,
      total: ids.length,
      solved,
      percent: completionPercent(solved, ids.length),
    }
  })
}

/** 章別の解答済み問題数・正答率。どの章にも属さない問題の章 ID も末尾に出す。 */
export function summarizeChapters(
  chapters: ChapterLike[],
  questions: QuestionLike[],
  chapterStats: (chapter: string) => Stats,
) {
  const known = new Set(chapters.map((c) => c.chapter))
  const unknown = [...new Set(questions.map((q) => q.chapter))].filter((c) => !known.has(c))
  const rows = [
    ...chapters.map((c) => ({ chapter: c.chapter, title: c.title, known: true })),
    ...unknown.map((c) => ({ chapter: c, title: c, known: false })),
  ]
  return rows.map((r) => {
    const s = chapterStats(r.chapter)
    const total = questions.filter((q) => q.chapter === r.chapter).length
    return { ...r, total, attempted: s.attempted, ratePercent: completionPercent(s.correct, s.attempted) }
  })
}

/** 間違えた問題 ID を問題文付きに解決する。問題集に無い ID は捨てる。 */
export function wrongQuestions(ids: string[], questions: QuestionLike[], chapters: ChapterLike[]) {
  const titles = new Map(chapters.map((c) => [c.chapter, c.title]))
  const byId = new Map(questions.map((q) => [q.id, q]))
  return ids.flatMap((id) => {
    const q = byId.get(id)
    return q ? [{ id, text: q.text, chapter: q.chapter, chapterTitle: titles.get(q.chapter) ?? q.chapter }] : []
  })
}
