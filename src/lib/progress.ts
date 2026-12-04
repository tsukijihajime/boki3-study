export type Store = Pick<Storage, 'getItem' | 'setItem'>

type Entry = { chapter: string; last: boolean; everCorrect: boolean }
type Data = Record<string, Entry>

function load(store: Store | null, key: string): Data {
  if (!store) return {}
  try {
    const raw = store.getItem(key)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: Data = {}
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      const e = v as Partial<Entry> | null
      if (e && typeof e.chapter === 'string' && typeof e.last === 'boolean') {
        out[id] = { chapter: e.chapter, last: e.last, everCorrect: e.everCorrect === true || e.last }
      }
    }
    return out
  } catch {
    return {}
  }
}

export function createProgress(store: Store | null, set: 'public' | 'private') {
  const key = `boki3.progress.${set}`
  const data: Data = load(store, key)

  function record(questionId: string, chapter: string, correct: boolean): void {
    const prev = data[questionId]
    data[questionId] = { chapter, last: correct, everCorrect: correct || (prev?.everCorrect ?? false) }
    if (!store) return
    try {
      store.setItem(key, JSON.stringify(data))
    } catch {
      // 保存失敗は握りつぶし、メモリ内のみで継続
    }
  }

  function chapterStats(chapter: string) {
    let attempted = 0
    let correct = 0
    for (const e of Object.values(data)) {
      if (e.chapter !== chapter) continue
      attempted++
      if (e.last) correct++
    }
    return { attempted, correct, rate: attempted === 0 ? 0 : correct / attempted }
  }

  function wrongQuestionIds(): string[] {
    return Object.entries(data)
      .filter(([, e]) => !e.last)
      .map(([id]) => id)
  }

  function solvedCount(questionIds: string[]): number {
    return questionIds.filter((id) => data[id]?.everCorrect).length
  }

  return { record, chapterStats, wrongQuestionIds, solvedCount }
}
