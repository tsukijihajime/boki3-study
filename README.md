# 簿記3級 学習サイト

日商簿記3級の学習用サイト。解説（ステップ別）、仕訳ドリル、進捗確認を備える。VitePress 製の静的サイトで、GitHub Pages で公開する。

- 公開 URL: https://tsukijihajime.github.io/boki3-study/
- 進捗はブラウザの localStorage に保存される（サーバーには送られない）

## 起動方法

```bash
npm ci          # 依存関係のインストール
npm run dev     # 開発サーバー起動（手元専用の過去問も読み込まれる）
npm test        # 単体テスト
npm run build   # 本番ビルド（問題検証 → ビルド → dist 検査）
```

`npm run build` は `validate`（問題 JSON の検証）→ `vitepress build site` → `check-dist`（手元専用データ混入の検査）を順に実行する。出力先は `site/.vitepress/dist`。

## ディレクトリ構成

| パス | 内容 |
|---|---|
| `site/` | VitePress サイト本体（`site/steps/stepN/` が解説の章） |
| `data/questions/public/` | 公開してよい自作問題（JSON） |
| `data/questions/private/` | 手元専用の問題（git 管理外・公開ビルドに入らない） |
| `src/lib/` | 科目一覧・問題スキーマ検証・採点・進捗管理など |
| `scripts/` | ビルド時の検証スクリプト（`validate-questions.ts`, `check-dist.ts`） |
| `tests/` | テスト |
| `.github/workflows/deploy.yml` | `main` への push で自動デプロイ |

## 問題の追加方法

`data/questions/public/` の JSON ファイル（問題の配列）に 1 問追加する。

```json
{
  "id": "step1-ch2-020",
  "set": "public",
  "chapter": "step1-ch2",
  "type": "journal",
  "text": "手元の現金のうち 90,000 円を、普通預金口座に預け入れた。",
  "answer": [
    { "side": "debit", "account": "普通預金", "amount": 90000 },
    { "side": "credit", "account": "現金", "amount": 90000 }
  ],
  "explanation": "普通預金（資産）が増えたので借方、現金（資産）が減ったので貸方に記入する。",
  "reviewed": false
}
```

必須項目:

| 項目 | 内容 |
|---|---|
| `id` | 全問題で一意な文字列 |
| `set` | `"public"`（公開）または `"private"`（手元専用） |
| `chapter` | 対応する章。解説 `.md` の frontmatter `chapter` と同じ値 |
| `type` | 現在は `"journal"`（仕訳）のみ |
| `text` | 問題文 |
| `answer` | 仕訳の配列。各行は `side`（`debit` / `credit`）, `account`, `amount`（正の整数） |
| `explanation` | 解説 |
| `reviewed` | 本人が内容を確認済みなら `true` |

検証ルール（`npm run validate` と `npm run build` で自動チェックされ、違反するとビルドが失敗する）:

- 借方合計と貸方合計が一致すること
- 科目名は `src/lib/accounts.ts` の `ACCOUNTS` にあるものだけを使うこと
- 同じ側（借方／貸方）の同じ科目は 1 行にまとめること（合算する）
- `id` が重複しないこと

### `reviewed` の運用

自作・生成した問題は `reviewed: false` で追加し、本人が内容（仕訳・解説）を確認してから `true` に変更する。

## 章の追加方法

`site/steps/stepN/` に `.md` を追加する。ファイル先頭に frontmatter を必ず付ける。

```markdown
---
chapter: step2-ch6
title: 章のタイトル
order: 6
---

# 章のタイトル
```

- `chapter`: 章の識別子（問題 JSON の `chapter` と対応させる）
- `title`: 表示名
- `order`: 並び順
- `stepN` 内のすべての `.md` に frontmatter が必須（欠けているとビルドが失敗する）

## 過去問を手元専用に置く手順

過去問や市販教材の問題は著作物であり、**公開してはならない**。手元の開発サーバーでだけ使う。

1. `data/questions/private/` を作り、`*.json` を置く（形式は上記と同じ）。
2. 各問題は `"set": "private"` にする。
3. `npm run dev` で起動すると読み込まれる。

仕組みと注意:

- `data/questions/private/` は `.gitignore` 済みで、GitHub に上がらない。
- private の問題は dev 起動時のみ読み込まれ、公開ビルド（`npm run build`）には入らない。`check-dist` は、dist に `set: "private"` の印があれば常に、private ファイルが手元にあるときはその問題文・解説の混入も検出して失敗させる。CI には private ファイルが無いため、一次防御は `.gitignore`（と validate による set/フォルダの整合チェック）である。
- 過去問を `data/questions/public/` に置いたり、`set: "public"` にしたりしないこと。
- バックアップは本人が別途（OneDrive など）行う。このリポジトリでは保存されない。

## 初回の GitHub 設定

初めて公開するときは、リポジトリの Settings → Pages → Source を「GitHub Actions」に設定する。以後、デプロイ用ワークフロー（`.github/workflows/deploy.yml`）は `main` への push で起動する。
