import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import DrillPlayer from './DrillPlayer.vue'

// 後続タスクで Roadmap / ProgressBoard もここに登録する
export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DrillPlayer', DrillPlayer)
  },
} satisfies Theme
