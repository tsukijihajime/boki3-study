import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import DrillPlayer from './DrillPlayer.vue'
import Roadmap from './Roadmap.vue'
import ProgressBoard from './ProgressBoard.vue'
import MockExam from './MockExam.vue'
import Glossary from './Glossary.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DrillPlayer', DrillPlayer)
    app.component('Roadmap', Roadmap)
    app.component('ProgressBoard', ProgressBoard)
    app.component('MockExam', MockExam)
    app.component('Glossary', Glossary)
  },
} satisfies Theme
