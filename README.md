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

Excel などで過去問を整形して CSV にし、変換ツールで問題 JSON にする。

1. Excel で縦持ち形式の表を作る（1 行 = 仕訳の 1 行）。雛形は [docs/private-import-template.csv](docs/private-import-template.csv)。
   - 列名（1 行目）: `id, chapter, text, side, account, amount, explanation, reviewed`（`reviewed` は省略可。省略時は未確認）
   - 列名は英語の `id, chapter, text, ...` のまま使う（「問題文」など日本語にすると「ヘッダ行が無い可能性があります」と出る）
   - `id` は 40 文字以内。`id` が同じ行を 1 問にまとめる。`chapter`・`text`・`explanation` は 1 行目だけに書けばよい
   - `side` は「借方」「貸方」（`debit` / `credit` も可）
   - `account` は `src/lib/accounts.ts` の勘定科目名と同じ表記で書く（無い科目はエラーになる）
   - `amount` は「1,000」「¥1,000」「1000円」のいずれでもよい（正の整数）
   - `chapter` は `site/steps` の各章 frontmatter の `chapter`（例: `step1-ch2`）
   - `reviewed` は `true` / `TRUE` / `1`（確認済み）、`false` / `FALSE` / `0` / 空（未確認）のみ。それ以外はエラー。同じ `id` の複数行のうち 1 行でも `true` なら、その問題は確認済みになる（OR）
   - ヘッダより右に値のある行はエラー（列ずれの検出）
2. 「CSV UTF-8（コンマ区切り）」で `data/questions/private/csv/` に保存する（フォルダが無ければ作る）。
3. `npm run import:private` を実行する。`csv/foo.csv` が `data/questions/private/foo.json` に変換される。エラーがあるとファイルごとにエラー一覧を表示し、何も書き出さない。`id` が `data/questions/public/` や他の private の JSON と重複する場合もエラーになる。
4. `npm run dev` で起動すると、ドリルの「手元専用」に出題される。

仕組みと注意:

- `data/questions/private/` は `.gitignore` 済みで、GitHub に上がらない。
- private の問題は dev 起動時のみ読み込まれ、公開ビルド（`npm run build`）には入らない。`check-dist` は、dist に `set: "private"` の印があれば常に、private ファイルが手元にあるときはその問題文・解説の混入も検出して失敗させる。CI には private ファイルが無いため、一次防御は `.gitignore`（と validate による set/フォルダの整合チェック）である。
- 過去問を `data/questions/public/` に置いたり、`set: "public"` にしたりしないこと。
- CSV と変換後の JSON はどちらも `data/questions/private/` 配下にあり、`.gitignore` 済みで GitHub に上がらない。
- バックアップは本人が別途（OneDrive など）行う。このリポジトリでは保存されない。
- 変換ツールは問題文・解説を画面（標準出力・標準エラー）に表示しない。エラー表示も、値は勘定科目名（20 文字以内）などに限る。
- 変換すると、同名の既存 JSON は確認なしで上書きされる（`上書き: foo.json` と表示する）。直接 JSON を編集した場合は、変換前に退避すること。
- CSV を削除・改名しても、以前に作った JSON は自動では消えない。CSV に対応しない JSON が残っていると変換時に警告を出す。不要なら `data/questions/private/` から手動で削除すること。
- 過去問は権利者の著作物なので、公開しない（`data/questions/public/` に置かない、共有しない）。

## 模擬試験（手元専用）

日本商工会議所の公式サンプル問題（第1問・仕訳）を、本番と同じ記号選択（ア〜カ）で通しで解くモードです。`/mock` で利用できます。

- 第1問の公式サンプル専用です。`data/questions/private/mock/*.json`（1 ファイル = 1 回）に置きます。`.gitignore` 済みで、GitHub には上がりません。
- `npm run dev` のときだけ読み込まれ、公開ビルドの `/mock` には「データがない」旨の案内しか出ません。
- JSON の要点: `id`, `title`, `source`, `answerSource`（`"TAC"` または `"self-solved"`）, `reviewed`, `items`。`items` の各要素は `no`（1 からの連番）, `text`（問題文）, `choices`（`ア`〜`カ` の 6 個、各 `key` と `account`）, `answer`（正解の仕訳。`side`, `account`, `amount`。`account` は `choices` の科目名）です。
- 配点は PDF に記載がないため、1 問 3 点・45 点満点は目安です。
- TAC の模範解答の著作権は TAC にあります。公開しないでください（`data/questions/public/` に置かない、共有しない）。
- 構造は `npm run validate` で検査され、`npm run build` の `check-dist` が dist への混入を検査します。

## 用語集

`/glossary` で、簿記の用語と勘定科目を検索・分類絞り込み・五十音順で引けます。用語データは `data/glossary/terms.json` に置く公開データです（ファイルが無い間は「用語がまだありません」と表示します）。

用語を足すには、`terms` 配列に次の形式の要素を追加します。

```json
{
  "id": "kari-ukekin",
  "term": "仮受金",
  "reading": "かりうけきん",
  "category": "liability",
  "definition": "内容や相手がまだ分からない入金を、一時的に記録しておく勘定科目です。",
  "side": "credit",
  "example": "（借）現金 1,000 （貸）仮受金 1,000",
  "related": ["仮払金"],
  "chapter": "step1-ch2",
  "note": "制度改定などの補足",
  "reviewed": false
}
```

- 必須は `id`, `term`, `reading`, `category`, `definition`, `reviewed`。`side`, `example`, `related`, `chapter`, `note` は省略できます。
- `reading` はひらがなで書きます（長音「ー」と中点「・」は可）。五十音の見出しと検索に使います。
- `category` は `asset`（資産）, `liability`（負債）, `equity`（純資産）, `revenue`（収益）, `expense`（費用）, `basic`（基本用語）, `transaction`（取引）, `book`（帳簿）, `closing`（決算）, `tax`（税金）のいずれかです。
- `npm run validate` が次を検査します。`id` は英数小文字とハイフンで重複なし、`term` は空でなく重複なし、`reading` はひらがな等のみ、`definition` は 1〜400 字、`example` は 1〜200 字、`side` は `debit` か `credit`、`related` は実在する別の用語名、`chapter` は `site/steps` に実在する章 id、`reviewed` は真偽値です。
- `src/lib/accounts.ts` の勘定科目はすべて用語として収録する必要があります。勘定科目の用語は、`category` が資産・負債・純資産・収益・費用のいずれかで、`side`（増える側）が必須です。
- 説明は教科書や過去問の文章を写さず、自分の言葉で書きます。確認が済んだら `reviewed` を `true` にします（`false` の間は画面に「未確認」と出ます）。

## 初回の GitHub 設定

初めて公開するときは、リポジトリの Settings → Pages → Source を「GitHub Actions」に設定する。以後、デプロイ用ワークフロー（`.github/workflows/deploy.yml`）は `main` への push で起動する。
