# ミタッケ / Mitakke

見たものに、また会える。 / Get back to what you saw.

どのアプリで見たものも、共有ボタンから「ミタッケ」を選ぶだけで残せる iPhone アプリ。データは端末の中だけに保存する。

## 必要な環境

- Node.js 24
- Expo SDK 58（iOS のみ）
- 共有拡張を含むビルドは EAS Build で行う（ローカルのネイティブビルドは不要）

## セットアップ

```sh
npm install
```

## 確認

```sh
npm test            # ユニットテスト（jest）
npm run lint        # eslint（警告も失敗）
npx tsc --noEmit    # 型検査
```

### Expo Go

```sh
npx expo start --ios
```

Expo Go には共有拡張も App Group も無いため、共有の取り込みは動かない。画面の確認用。

### シミュレータ用ビルドと共有拡張

```sh
eas build -p ios --profile simulator
```

成果物（`.app`）をシミュレータにインストールする。共有拡張は、Safari の共有ボタン → アプリの列の最後の「その他」→「編集」でミタッケを追加すると使える。

## 共有の仕組み

共有拡張（`targets/share/`、Swift）が URL を App Group `group.com.yjn279.mitakke` の `inbox/<UUID>.json` に1件1ファイルで書く。

```json
{"id": "<UUID 小文字>", "url": "https://…", "text": "共有テキスト または null", "savedAt": "2026-11-28T09:15:00.000Z"}
```

本体は起動時と前面に戻るたびに inbox を読み、検証できたものを SQLite に登録してからファイルを消す。検証に通らないファイルは残し、理由をホームに表示する。

## 入力欄

ホーム最上部の入力欄は検索と追加を兼ねる。`http://` か `https://` で始まるホスト付きの URL なら「保存」を出し、それ以外は検索語として即時に絞り込む（空白で区切った語をすべて含む項目。3文字以上は FTS5 trigram、2文字以下は LIKE）。同じ正規化 URL（`src/lib/url.ts`）の再保存は新しい項目を作らず、保存日時を更新する。共有の取り込みと手動追加は同じ登録処理（`saveItem`）を通る。

## メタデータとサムネイル

保存した項目は端末からページの提供元へ直接取りに行き、タイトル・発信者・説明文（検索専用）・サムネイルを記録する（`src/meta/`）。取得元は YouTube と X が oEmbed、TikTok がページ内の JSON、Instagram と Web が OGP（Twitter カード、`<title>` の順）。発信者は X と TikTok が URL の `@handle`。

状態は `pending`（取得待ち）・`ok`・`failed`。通信の失敗、HTTP エラー、主な取得元にタイトルが無い、サムネイルの保存の失敗のどれかで `failed` になり、それまでに取れた値は残す。`failed` は一覧に「情報を取得できませんでした」と出る。取得は1件10秒で打ち切り、同時に3件まで（`src/meta/limits.ts`）。起動時と項目の追加のたびに `pending` を取得し、`failed` は同じ URL が再保存されたときに取り直す。サムネイルはアプリの Documents の `thumbnails/` に保存する（DB にはファイル名だけ）。

DB のスキーマは `src/db/sql.ts` の1か所にあり、変えたときはアプリ（Expo Go なら Expo Go）を消して入れ直す。

## 一覧

各行はサムネイル（無い間はプラットフォームのアイコン、取得中は進行表示）、タイトル（無ければ共有テキスト、それも無ければドメイン）、プラットフォームのアイコン、発信者、保存日。取得に失敗した行は小さく一文を添える。行を左にスワイプすると「削除」が出て、押すと項目・検索の索引・サムネイルのファイルが消える（`src/db/index.ts` の `deleteItem`）。0件のときは共有の仕方と URL の貼り付けを案内し、検索で0件のときは「見つかりませんでした」だけを出す。ライト/ダークは端末に従い、色・余白・文字サイズは `src/theme/` だけで定義する。

## 表示名と言語

表示名の正は `locales/ja.json`（ミタッケ）と `locales/en.json`（Mitakke）。本体の表示名は `app.json` の `locales` から、共有拡張の表示名は `plugins/with-extension-display-names.js` が prebuild の中で同じファイルから作る（`targets/share/*.lproj` は生成物で、コミットしない）。

## ディレクトリ構成

```
src/app/        ルート（ホーム）
src/components/ 一覧の行（スワイプ削除）・プラットフォームのアイコン・空の状態
src/db/         SQLite のスキーマ・登録・検索・削除
src/inbox/      inbox の検証と取り込み
src/i18n/       日英の文言（`src/` で日本語を書くのはここだけ。コメントとテスト名は英語、日本語のテストデータは `\u` エスケープ）
src/lib/        純粋な関数（URL の判定と正規化、日付、ID）
src/meta/       メタデータの抽出・取得の流れ・サムネイルの保存
src/theme/      色・余白・文字サイズ
targets/share/  共有拡張（Swift）
locales/        表示名
plugins/        config plugin
```
