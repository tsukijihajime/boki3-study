/// <reference types="vite/client" />
import type { Chapter } from '../../../src/lib/chapters'

declare module 'vitepress' {
  namespace DefaultTheme {
    interface Config {
      chapters?: Chapter[]
    }
  }
}
