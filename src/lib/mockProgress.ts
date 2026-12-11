import type { Store } from './progress'

type Entry = { best: number; attempts: number; lastPoints: number }
type Data = Record<string, Entry>

const KEY = 'boki3.mock.private'

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function load(store: Store | null): Data {
  if (!store) return {}
  try {
    const raw = store.getItem(KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: Data = {}
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      const e = v as Partial<Entry> | null
      if (e && isNum(e.best) && isNum(e.attempts) && isNum(e.lastPoints)) {
        out[id] = { best: e.best, attempts: e.attempts, lastPoints: e.lastPoints }
      }
    }
    return out
  } catch {
    return {}
  }
}

export function createMockProgress(store: Store | null) {
  const data = load(store)

  /** correct は将来の表示用に受け取る（保存するのは点数のみ）。 */
  function record(setId: string, _correct: number, points: number): void {
    const prev = data[setId]
    data[setId] = {
      best: Math.max(prev?.best ?? 0, points),
      attempts: (prev?.attempts ?? 0) + 1,
      lastPoints: points,
    }
    if (!store) return
    try {
      store.setItem(KEY, JSON.stringify(data))
    } catch {
      // 保存失敗は握りつぶし、メモリ内のみで継続
    }
  }

  function get(setId: string): Entry | null {
    const e = data[setId]
    return e ? { ...e } : null
  }

  return { record, get }
}
