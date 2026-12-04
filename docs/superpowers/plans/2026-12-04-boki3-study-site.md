# 簿記3級 学習サイト 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 解説・自動採点の仕訳ドリル・進捗記録を持つ簿記3級の学習サイトを、GitHub Pages に自動公開できる形で作る。

**Architecture:** VitePress（Markdown 解説）に Vue コンポーネントでドリルと進捗画面を載せる。採点・検証・進捗保存は UI から独立した TypeScript 関数（`src/lib/`）にして Vitest で検証する。問題は JSON で管理し、公開用（自作）と手元専用（過去問）をディレクトリで分ける。手元専用は dev 起動時のみ読み込み、公開ビルドと成果物検査で混入を防ぐ。

**Tech Stack:** VitePress、Vue 3、TypeScript、Vitest、gray-matter、GitHub Actions（Pages デプロイ）。

**Spec:** `docs/superpowers/specs/2026-12-04-boki3-study-site-design.md`

## Global Constraints

- 公開先は GitHub Pages（静的のみ）。リポジトリは public、`tsukijihajime/boki3-study`。VitePress の `base` は `/boki3-study/`。
- 公開リポジトリ・公開サイトに日商簿記の過去問を含めない。手元専用データは `data/questions/private/` に置き `.gitignore` する。
- 進捗保存は localStorage のみ。キーは公開用 `boki3.progress.public`、手元専用 `boki3.progress.private`（混ぜない）。
- 勘定科目は固定リストから選ぶ。仕訳の行順入れ替えは正解、合算仕訳・別科目名は不正解。
- 問題データは `type` 項目を持つ（初期は `"journal"` のみ）。`reviewed`（本人確認済み）項目を持ち、未確認はドリルで「未確認」表示。
- 解説・問題は自作。教科書・過去問の文章、問題の数値・設定は流用しない。
- 章・問題の追加はコード修正なしで反映される（Markdown と JSON の追加のみ）。
- コミットメッセージは日本語。スマホ・PC 両対応（VitePress 標準テーマの範囲）。

## Review Focus

- 手元専用データが無い環境（GitHub Actions、他 PC）で公開サイトが正常に動く。
- localStorage が使えない・中身が壊れている（プライベートブラウズ、手動編集）でも画面が落ちない。
- 問題 0 件の章・全体で完了率・正答率が 0 除算にならない（0% 表示）。
- 金額入力に全角数字・カンマ・空欄・0・負数・小数が来ても採点が落ちず、不正解として扱う。
- 同じ科目が同側に複数行ある仕訳や、問題 ID の重複をビルド時に検出する。
- `base` が `/boki3-study/` のとき、ドリルや進捗への内部リンク・JSON 読み込みが切れない。

## ファイル構成

- `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore` — 環境
- `site/.vitepress/config.ts` — VitePress 設定（base、章からのサイドバー生成）
- `site/.vitepress/theme/index.ts` — コンポーネント登録
- `site/.vitepress/theme/DrillPlayer.vue` / `ProgressBoard.vue` / `Roadmap.vue` — UI
- `site/index.md`, `site/drill.md`, `site/progress.md` — トップ・ドリル・進捗ページ
- `site/steps/step{1,2}/*.md` — 解説（frontmatter に `chapter`, `title`, `order`）
- `src/lib/accounts.ts` — 勘定科目リスト
- `src/lib/schema.ts` — 型と `validateQuestions`
- `src/lib/grade.ts` — 採点
- `src/lib/progress.ts` — 進捗ストア
- `src/lib/chapters.ts` — 章一覧
- `src/lib/loadQuestions.ts` — 問題読み込み（公開 + 手元専用）
- `data/questions/public/*.json` — 自作問題 / `data/questions/private/` — 過去問（gitignore）
- `scripts/validate-questions.ts`, `scripts/check-dist.ts` — ビルド時検査
- `.github/workflows/deploy.yml` — 自動デプロイ
- `tests/*.test.ts` — Vitest

---

### Task 1: プロジェクト土台

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `site/.vitepress/config.ts`, `site/index.md`
- 状態: `git init` を実行（現状は git リポジトリではない）

**Interfaces:**
- Produces: npm scripts `dev`（VitePress dev）、`build`（`validate` → VitePress build → `check-dist`）、`validate`、`check-dist`、`test`（vitest run）。

- [ ] **Step 1:** `git init`、`.gitignore` に `node_modules/`, `site/.vitepress/dist/`, `site/.vitepress/cache/`, `data/questions/private/` を記載。
- [ ] **Step 2:** `npm init` 後、`vitepress`, `vue`, `typescript`, `vitest`, `gray-matter`, `tsx` を devDependencies に入れる。scripts は上記の名前で定義（`validate`/`check-dist` は Task 6 で実体ができるまで `echo` でよい）。
- [ ] **Step 3:** `site/.vitepress/config.ts` に `title: '簿記3級 学習サイト'`, `lang: 'ja-JP'`, `base: '/boki3-study/'`, `srcDir` は `site`（config が `site/.vitepress` にあるため既定で `site`）を設定。`site/index.md` に仮のトップを置く。
- [ ] **Step 4:** Run: `npm run build` — Expected: 成功し `site/.vitepress/dist/index.html` ができる。`npm test` — Expected: テスト 0 件で正常終了（`passWithNoTests: true`）。
- [ ] **Step 5: Commit:** `git add -A && git commit -m "VitePress の土台とテスト環境を追加"`

### Task 2: 勘定科目と問題データの検証

**Files:**
- Create: `src/lib/accounts.ts`, `src/lib/schema.ts`, `tests/schema.test.ts`

**Interfaces:**
- Produces:
  - `export const ACCOUNTS: readonly string[]` — 3級の主要勘定科目（現金、当座預金、普通預金、売掛金、買掛金、受取手形、支払手形、商品、仕入、売上、備品、建物、車両運搬具、資本金、借入金、貸付金、給料、支払家賃、受取利息、支払利息、租税公課、減価償却費 等。網羅は実装者が3級範囲で決める）。
  - `export type JournalLine = { side: 'debit' | 'credit'; account: string; amount: number }`
  - `export type Question = { id: string; set: 'public' | 'private'; chapter: string; type: 'journal'; text: string; answer: JournalLine[]; explanation: string; reviewed: boolean }`
  - `export function validateQuestions(items: { file: string; data: unknown }[]): string[]` — エラーメッセージの配列（空なら正常）。各メッセージにファイル名と問題 ID を含める。

- [ ] **Step 1: 失敗するテストを書く**（`tests/schema.test.ts`）。ヘルパー `q(overrides)` で正しい問題を作り、次を検証:
  - 正しい問題 → `[]`
  - 借方 1,000 / 貸方 900 → エラーが 1 件以上で、メッセージに `借方` と `貸方` の不一致を示す語と問題 ID を含む
  - 科目 `現金X`（リスト外）→ エラー
  - `amount` が 0、-1、1.5 → それぞれエラー
  - 同じ `id` が 2 ファイルにある → 重複エラー（ファイル名を両方含む）
  - `reviewed` 欠落、`type` が未知値 → エラー
  - 同じ科目が借方に 2 行ある問題 → エラー（合算仕訳に統一させるため）
- [ ] **Step 2:** Run: `npx vitest run tests/schema.test.ts` — Expected: FAIL（未実装）。
- [ ] **Step 3:** `validateQuestions` を実装。入力は `unknown` を安全に検査する（型ガードで）。
- [ ] **Step 4:** 同コマンド — Expected: PASS。
- [ ] **Step 5: Commit:** `git commit -m "勘定科目リストと問題データ検証を追加"`

### Task 3: 採点ロジック

**Files:**
- Create: `src/lib/grade.ts`, `tests/grade.test.ts`

**Interfaces:**
- Consumes: `JournalLine`（Task 2）。
- Produces:
  - `export function parseAmount(raw: string): number | null` — 全角数字・カンマ（`,` `，`）・前後空白を許容。空・0・負数・小数・数字以外は `null`。
  - `export function gradeJournal(answer: JournalLine[], input: JournalLine[]): { correct: boolean }`

- [ ] **Step 1: 失敗するテストを書く:**
  - `parseAmount('１,２００')` → `1200`、`'1200'` → `1200`、`''` / `'0'` / `'-5'` / `'1.5'` / `'abc'` → `null`
  - 正解 `[借方 現金 1000, 貸方 売上 1000]` に対し、行順を逆にした入力 → `correct: true`
  - 金額違い、科目違い、行の不足、行の余り → `correct: false`
  - 借方に `現金 500` と `現金 500` を 2 行入力（正解は `現金 1000` 1 行）→ `correct: false`
  - 複数行の正解（借方 2 行・貸方 1 行）を順不同で入力 → `true`
- [ ] **Step 2:** Run: `npx vitest run tests/grade.test.ts` — Expected: FAIL。
- [ ] **Step 3:** 実装。側・科目・金額を正規化して並べ替えて完全一致で比較する。
- [ ] **Step 4:** 同コマンド — Expected: PASS。
- [ ] **Step 5: Commit:** `git commit -m "仕訳の採点と金額パースを追加"`

### Task 4: 進捗ストア

**Files:**
- Create: `src/lib/progress.ts`, `tests/progress.test.ts`

**Interfaces:**
- Produces:
  - `export type Store = Pick<Storage, 'getItem' | 'setItem'>`
  - `export function createProgress(store: Store | null, set: 'public' | 'private')` が次を返す:
    - `record(questionId: string, chapter: string, correct: boolean): void`
    - `chapterStats(chapter: string): { attempted: number; correct: number; rate: number }`（`rate` は 0〜1。試行 0 なら 0）
    - `wrongQuestionIds(): string[]`（直近の結果が不正解の問題）
    - `solvedCount(questionIds: string[]): number`（1 度でも正解した数）
  - localStorage キー: `boki3.progress.${set}`。

- [ ] **Step 1: 失敗するテストを書く**（メモリ上の偽 Store を使う）:
  - 記録後に `chapterStats` が `{attempted: 2, correct: 1, rate: 0.5}`
  - 試行 0 の章は `{attempted: 0, correct: 0, rate: 0}`
  - 不正解 → 後で正解にすると `wrongQuestionIds` から消える
  - `public` と `private` の記録が互いに見えない
  - Store が `null`、`getItem` が壊れた JSON（`'{{'`）を返す、`setItem` が例外を投げる → いずれも例外を出さず、空の進捗として動く
- [ ] **Step 2:** Run: `npx vitest run tests/progress.test.ts` — Expected: FAIL。
- [ ] **Step 3:** 実装。保存失敗時は握りつぶしてメモリ内のみで動作を続ける。
- [ ] **Step 4:** 同コマンド — Expected: PASS。
- [ ] **Step 5: Commit:** `git commit -m "localStorage 進捗ストアを追加"`

### Task 5: 章一覧とサイドバー自動生成

**Files:**
- Create: `src/lib/chapters.ts`, `tests/chapters.test.ts`
- Modify: `site/.vitepress/config.ts`

**Interfaces:**
- Produces:
  - `export type Chapter = { chapter: string; title: string; step: number; order: number; link: string }`
  - `export function listChapters(stepsDir: string): Chapter[]` — `stepsDir/step{N}/*.md` の frontmatter（`chapter`, `title`, `order`）を読み、step→order 順に返す。`link` は `/steps/step1/ファイル名`（`.md` なし）。
- config.ts は `listChapters` でサイドバーを組む。

- [ ] **Step 1: 失敗するテストを書く**（一時ディレクトリに 3 ファイルを作成）:
  - step2 → step1 の順に作っても step1 先頭・order 昇順で返る
  - `chapter` 欠落の md → 例外でファイル名を示す
  - `chapter` が重複 → 例外
- [ ] **Step 2:** Run: `npx vitest run tests/chapters.test.ts` — Expected: FAIL。
- [ ] **Step 3:** 実装し、`config.ts` の `themeConfig.sidebar` と `nav`（解説・ドリル・進捗）に反映。
- [ ] **Step 4:** Run: `npx vitest run tests/chapters.test.ts` PASS、`npm run build` 成功。
- [ ] **Step 5: Commit:** `git commit -m "章一覧の取得とサイドバー自動生成を追加"`

### Task 6: 問題の読み込みと混入防止

**Files:**
- Create: `src/lib/loadQuestions.ts`, `scripts/validate-questions.ts`, `scripts/check-dist.ts`, `data/questions/public/sample.json`, `tests/dist-check.test.ts`
- Modify: `package.json`（`validate` / `check-dist` を実体に）

**Interfaces:**
- Consumes: `validateQuestions`, `Question`（Task 2）。
- Produces:
  - `export function loadQuestions(): { public: Question[]; private: Question[] }` — `import.meta.glob` で公開側を常に、手元専用側は `import.meta.env.DEV` のときだけ読む。手元専用ディレクトリが空・無しでもエラーにしない。
  - `scripts/validate-questions.ts` — `data/questions/**/*.json` を読み `validateQuestions` を実行。エラーがあれば表示して終了コード 1。`private` ディレクトリが無くても成功。
  - `scripts/check-dist.ts` / 関数 `findPrivateLeak(distDir: string): string[]` — dist 内のファイルに `"set":"private"` または `"set": "private"` が含まれるファイル名を返す。1 件でもあれば終了コード 1。

- [ ] **Step 1: 失敗するテストを書く**（`tests/dist-check.test.ts`）: 一時ディレクトリに `a.js`（`"set":"private"` を含む）と `b.js`（含まない）→ `findPrivateLeak` が `a.js` のみ返す。混入なしなら `[]`。
- [ ] **Step 2:** Run: `npx vitest run tests/dist-check.test.ts` — Expected: FAIL。
- [ ] **Step 3:** `findPrivateLeak`、`scripts/*`、`loadQuestions` を実装。`sample.json` は検証を通る 2 問（現金売上、掛仕入）。
- [ ] **Step 4:** Run: `npm run validate` 成功。`data/questions/private/x.json` に不一致の問題を置くと `validate` が失敗することを確認後、削除。`npm run build` — Expected: 成功し、`check-dist` も通る。
- [ ] **Step 5: Commit:** `git commit -m "問題読み込みと過去問混入チェックを追加"`

### Task 7: ドリル UI

**Files:**
- Create: `site/.vitepress/theme/DrillPlayer.vue`, `site/.vitepress/theme/index.ts`, `site/drill.md`

**Interfaces:**
- Consumes: `loadQuestions`（Task 6）、`gradeJournal`, `parseAmount`（Task 3）、`createProgress`（Task 4）、`ACCOUNTS`（Task 2）。
- Produces: `<DrillPlayer />` — `drill.md` に埋め込む。

- [ ] **Step 1:** 画面仕様を実装: 章・問題セット（公開 / 手元専用。手元専用は存在するときだけ選択肢に出す）で絞り込み → 問題文表示 → 仕訳入力行（側の選択、科目のプルダウン、金額のテキスト入力。行の追加・削除）→ 「採点」で正誤と解説を表示 → `record` で進捗保存 → 「次の問題」。`reviewed: false` の問題には「未確認」バッジを出す。金額が `parseAmount` で `null` のときは採点せず入力エラーを表示。入力 UI はタップしやすい大きさ（最小 44px 程度）にする。
- [ ] **Step 2:** `npm run dev` で `sample.json` の 2 問を解き、正解・不正解・金額エラー・「未確認」表示を確認する。ブラウザ幅 375px でも崩れないことを確認する。
- [ ] **Step 3:** `npm run build` で成功を確認し、`npm run dev` で `/boki3-study/drill` が開くことを確認する。
- [ ] **Step 4: Commit:** `git commit -m "仕訳ドリルの UI を追加"`

### Task 8: 進捗・ロードマップ画面

**Files:**
- Create: `site/.vitepress/theme/ProgressBoard.vue`, `site/.vitepress/theme/Roadmap.vue`, `site/progress.md`
- Modify: `site/index.md`, `site/.vitepress/theme/index.ts`

**Interfaces:**
- Consumes: `listChapters`（ビルド時に config から章データを `themeConfig` 経由で渡す）、`loadQuestions`、`createProgress`。
- Produces: `<Roadmap />`（トップに配置。ステップ 1〜4 ごとに章数・完了率バー）、`<ProgressBoard />`（章別の試行数・正答率、間違えた問題の一覧と「この問題を解く」リンク）。

- [ ] **Step 1:** 完了率は「章の問題のうち 1 度でも正解した数 / 章の問題数」、問題 0 件の章は 0%。ステップ 3〜4 の章が無くてもロードマップに空のステップとして表示する。
- [ ] **Step 2:** `npm run dev` でドリルを数問解いた後、トップのバーと進捗画面の数値が合うこと、localStorage を空にしても画面が表示されることを確認する。
- [ ] **Step 3:** `npm run build` 成功を確認。
- [ ] **Step 4: Commit:** `git commit -m "ロードマップと進捗画面を追加"`

### Task 9: ステップ1 の解説と問題（Claude が下書き）

**Files:**
- Create: `site/steps/step1/*.md`（章ごと）、`data/questions/public/step1-*.json`

- [ ] **Step 1:** 章を作る（各章 frontmatter に `chapter: step1-chN`, `title`, `order`）: ① 簿記とは・資産/負債/純資産/収益/費用 ② 取引と仕訳の考え方（借方・貸方）。各章に定義・具体例・まとめを自作の文章で書く。
- [ ] **Step 2:** 自作問題を各章に合計 15〜20 問、JSON で作る（`type: "journal"`, `reviewed: false`, `set: "public"`, ID は `step1-chN-001` 形式）。教科書・過去問の例題をそのまま・数値のみ変えて使わない。
- [ ] **Step 3:** Run: `npm run validate` — Expected: エラー 0（借方貸方一致・科目リスト内・ID 重複なし）。`npm run build` 成功。
- [ ] **Step 4:** 本人確認用に、問題一覧（ID・問題文・正解仕訳）を Markdown 1 枚に出力し、本人に確認依頼する。確認が済んだ問題だけ `reviewed: true` にする。
- [ ] **Step 5: Commit:** `git commit -m "ステップ1の解説と自作問題を追加"`

### Task 10: ステップ2 の解説と問題（Claude が下書き）

**Files:**
- Create: `site/steps/step2/*.md`、`data/questions/public/step2-*.json`

- [ ] **Step 1:** 章を作る（`chapter: step2-chN`）: ① 現金・預金 ② 商品売買（三分法・掛取引）③ 手形・債権債務 ④ 固定資産・減価償却の入口 ⑤ 給料・税金・その他の取引。
- [ ] **Step 2:** 自作問題を合計 40 問前後。Task 9 と同じ規則。
- [ ] **Step 3:** Run: `npm run validate`、`npm run build` — Expected: 成功。
- [ ] **Step 4:** 本人確認用の一覧を出し、確認済みの問題だけ `reviewed: true` にする。
- [ ] **Step 5: Commit:** `git commit -m "ステップ2の解説と自作問題を追加"`

### Task 11: 自動デプロイと公開

**Files:**
- Create: `.github/workflows/deploy.yml`、`README.md`

- [ ] **Step 1:** `deploy.yml`: `main` への push で `npm ci` → `npm test` → `npm run build`（`validate` と `check-dist` を含む）→ `actions/upload-pages-artifact`（`site/.vitepress/dist`）→ `actions/deploy-pages`。`permissions` は `pages: write`, `id-token: write`, `contents: read`。
- [ ] **Step 2:** `README.md`: 起動方法、問題の追加方法（JSON の例）、**過去問を手元専用に置く手順と `data/questions/private/` を GitHub に上げない注意**、バックアップは本人が行う旨。
- [ ] **Step 3:** Run: `npm test` と `npm run build` — Expected: 全成功。`data/questions/private/` を一時的に作って過去問風 JSON を置き、`npm run build` を実行しても `check-dist` が混入を検出する、または dist に含まれないことを確認後、削除。
- [ ] **Step 4:** **本人の確認を取ってから**、`gh repo create tsukijihajime/boki3-study --public` と初回 push、GitHub の Settings → Pages で Source を「GitHub Actions」に設定する（外部公開にあたるため、実行前に必ず確認）。
- [ ] **Step 5:** デプロイ完了後、公開 URL（`https://tsukijihajime.github.io/boki3-study/`）で、トップ・解説・ドリル・進捗が開くことを確認する。
- [ ] **Step 6: Commit:** `git commit -m "自動デプロイと README を追加"`

---

## セルフレビュー結果

- 設計書の対応: 公開/手元専用の二層（Task 1,6）、問題 JSON と `type`・`reviewed`（Task 2）、採点規則（Task 3）、進捗キー分離（Task 4）、自動反映とビルド時検証（Task 2,5,6）、画面構成（Task 7,8）、初期スコープのステップ 1〜2（Task 9,10）、公開運用（Task 11）。
- 型・名前の整合: `JournalLine` / `Question` / `validateQuestions` / `gradeJournal` / `parseAmount` / `createProgress` / `listChapters` / `loadQuestions` / `findPrivateLeak` は定義側と利用側で同名。
