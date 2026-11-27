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

## 表示名と言語

表示名の正は `locales/ja.json`（ミタッケ）と `locales/en.json`（Mitakke）。本体の表示名は `app.json` の `locales` から、共有拡張の表示名は `plugins/with-extension-display-names.js` が prebuild の中で同じファイルから作る（`targets/share/*.lproj` は生成物で、コミットしない）。

## ディレクトリ構成

```
src/app/        ルート（ホーム）
src/db/         SQLite のスキーマと登録・一覧
src/inbox/      inbox の検証と取り込み
src/i18n/       日英の文言
src/lib/        純粋な関数
src/theme/      色・余白・文字サイズ
targets/share/  共有拡張（Swift）
locales/        表示名
plugins/        config plugin
```
