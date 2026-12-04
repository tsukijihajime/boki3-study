import type { Question } from './schema'

// 公開問題は常に読む。手元専用（過去問）は開発サーバ時のみ読む。
// import.meta.env.DEV は本番ビルドで false に置換され、分岐ごと除去される。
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
