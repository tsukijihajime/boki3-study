import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { findPrivateLeak, findPrivateContentLeak } from '../src/lib/distCheck'

// 薄い CLI。実行判定（isMain 等）は置かず、呼ばれたら必ず検査する。
const dist = resolve('site/.vitepress/dist')
if (!existsSync(dist)) {
  console.error(`check-dist: dist が見つからない: ${dist}`)
  process.exit(1)
}
const leaks = [...new Set([...findPrivateLeak(dist), ...findPrivateContentLeak(dist, resolve('data/questions/private'))])]
if (leaks.length > 0) {
  console.error('check-dist: 過去問(private)の混入を検出:')
  for (const l of leaks) console.error(`  ${l}`)
  process.exit(1)
}
console.log('check-dist: OK（private 問題の混入なし）')
