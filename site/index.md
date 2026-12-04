---
title: 簿記3級 学習サイト
---

<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
const { theme } = useData()
// 章がまだ無い間は解説リンクを出さない（デッドリンク防止）
const firstChapter = computed(() => theme.value.chapters?.[0]?.link)
</script>

# 簿記3級 学習サイト

簿記3級の仕訳を、解説で学んでドリルで確かめるためのサイトです。ステップ順に進めると基礎から総合演習まで一通り学べます。

<p>
  <template v-if="firstChapter"><a :href="withBase(firstChapter)">解説を読む</a> ・ </template>
  <a :href="withBase('/drill')">仕訳ドリル</a> ・ <a :href="withBase('/progress')">進捗を見る</a>
</p>

## ロードマップ

<Roadmap />
