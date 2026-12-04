import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import matter from 'gray-matter'

export type Chapter = {
  chapter: string
  title: string
  step: number
  order: number
  link: string
}

export function listChapters(stepsDir: string): Chapter[] {
  if (!existsSync(stepsDir)) return []
  const result: Chapter[] = []
  const seen = new Map<string, string>()

  for (const entry of readdirSync(stepsDir, { withFileTypes: true })) {
    const m = /^step(\d+)$/.exec(entry.name)
    if (!entry.isDirectory() || !m) continue
    const step = Number(m[1])
    const dir = join(stepsDir, entry.name)
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.md')) continue
      const label = `${entry.name}/${file}`
      const { data } = matter(readFileSync(join(dir, file), 'utf8'))
      if (typeof data.chapter !== 'string' || !data.chapter) {
        throw new Error(`${label}: frontmatter に chapter がない`)
      }
      if (typeof data.title !== 'string' || !data.title) {
        throw new Error(`${label}: frontmatter に title がない`)
      }
      if (typeof data.order !== 'number') {
        throw new Error(`${label}: frontmatter の order が数値でない`)
      }
      const prev = seen.get(data.chapter)
      if (prev) {
        throw new Error(`chapter "${data.chapter}" が重複: ${prev} と ${label}`)
      }
      seen.set(data.chapter, label)
      result.push({
        chapter: data.chapter,
        title: data.title,
        step,
        order: data.order,
        link: `/steps/${entry.name}/${file.slice(0, -3)}`,
      })
    }
  }
  return result.sort((a, b) => a.step - b.step || a.order - b.order)
}
