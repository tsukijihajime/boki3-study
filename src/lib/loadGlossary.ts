import type { Term } from './glossary'

// 用語集は公開データ。ファイルが無い場合は空配列になる。
const modules = import.meta.glob<{ terms: Term[] }>('../../data/glossary/terms.json', {
  eager: true,
  import: 'default',
})

export function loadGlossary(): Term[] {
  return Object.values(modules).flatMap((m) => m.terms ?? [])
}
