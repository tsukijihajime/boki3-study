import type { Question } from './schema'
import type { MockSet } from './mock'

// 公開問題は常に読む。手元専用（過去問）は開発サーバ時のみ読む。
// eager: true の import は Vite が先頭へ巻き上げるため、分岐で除去されるわけではない。
// 本番では import.meta.env.DEV が false になり、結果が使われなくなった副作用なしの JSON を
// Rollup が tree-shake することで private が出力から外れる。最終的な安全網は scripts/check-dist.ts。
const publicModules = import.meta.glob<Question[]>('../../data/questions/public/*.json', {
  eager: true,
  import: 'default',
})

export function loadQuestions(): { public: Question[]; private: Question[] } {
  const pub = Object.values(publicModules).flat()
  let priv: Question[] = []
  if (import.meta.env.DEV) {
    const privateModules = import.meta.glob<Question[]>('../../data/questions/private/*.json', {
      eager: true,
      import: 'default',
    })
    priv = Object.values(privateModules).flat()
  }
  return { public: pub, private: priv }
}

/** 模擬試験セット（手元専用）。開発サーバ時のみ読み、本番では空配列。 */
export function loadMockSets(): MockSet[] {
  if (import.meta.env.DEV) {
    const mockModules = import.meta.glob<MockSet>('../../data/questions/private/mock/*.json', {
      eager: true,
      import: 'default',
    })
    return Object.values(mockModules)
  }
  return []
}
