import { defineConfig } from 'vitepress'
import { fileURLToPath } from 'node:url'
import { listChapters } from '../../src/lib/chapters'

const stepsDir = fileURLToPath(new URL('../steps', import.meta.url))
const chapters = listChapters(stepsDir)

const steps = [...new Set(chapters.map((c) => c.step))]
const sidebar = steps.map((step) => ({
  text: `ステップ${step}`,
  items: chapters
    .filter((c) => c.step === step)
    .map((c) => ({ text: c.title, link: c.link })),
}))

export default defineConfig({
  title: '簿記3級 学習サイト',
  lang: 'ja-JP',
  base: '/boki3-study/',
  themeConfig: {
    chapters,
    nav: [
      { text: '解説', link: chapters[0]?.link ?? '/' },
      { text: 'ドリル', link: '/drill' },
      { text: '模擬試験', link: '/mock' },
      { text: '用語集', link: '/glossary' },
      { text: '進捗', link: '/progress' },
    ],
    sidebar,
    search: { provider: 'local' },
  },
})
