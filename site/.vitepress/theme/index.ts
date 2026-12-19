import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import DrillPlayer from './DrillPlayer.vue'
import Roadmap from './Roadmap.vue'
import ProgressBoard from './ProgressBoard.vue'
import MockExam from './MockExam.vue'
import { defineAsyncComponent } from 'vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DrillPlayer', DrillPlayer)
    app.component('Roadmap', Roadmap)
    app.component('ProgressBoard', ProgressBoard)
    app.component('MockExam', MockExam)
    // 用語データが大きいため、/glossary を開くまで読み込まない
    app.component('Glossary', defineAsyncComponent(() => import('./Glossary.vue')))
  },
} satisfies Theme
