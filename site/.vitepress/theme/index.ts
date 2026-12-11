import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import DrillPlayer from './DrillPlayer.vue'
import Roadmap from './Roadmap.vue'
import ProgressBoard from './ProgressBoard.vue'
import MockExam from './MockExam.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DrillPlayer', DrillPlayer)
    app.component('Roadmap', Roadmap)
    app.component('ProgressBoard', ProgressBoard)
    app.component('MockExam', MockExam)
  },
} satisfies Theme
