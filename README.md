# のりしろ / Norishiro

記憶が、つながる。 / Your memories, connected.

どのアプリで見たものも、共有ボタンから「のりしろ」を選ぶだけで残せる iPhone アプリ。データは端末の中だけに保存する。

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

## シミュレータ用ビルドと共有拡張

```sh
eas build -p ios --profile simulator
```

成果物（`.app`）をシミュレータにインストールする。共有拡張は、Safari の共有ボタン → アプリの列の最後の「その他」→「編集」でのりしろを追加すると使える。

ビルドの種類は `eas.json` の `simulator`（署名なし）と `production`。`.app` の中には、`PlugIns/share.appex`（bundle ID `com.yjn279.mitakke.share`）、本体と拡張の App Group `group.com.yjn279.mitakke` のエンタイトルメント、ライト・ダーク・tinted のアイコン、集約済みの `PrivacyInfo.xcprivacy` が入る。`eas init` や `eas build` が `app.json` に書き足した設定（`extra.eas.build.experimental` など）は消してからコミットする。

TestFlight への提出（`eas submit -p ios --profile production`）は、`eas.json` の `submit` の `production` プロファイルを使い、App Store Connect API キーを環境変数 `ASC_KEY_PATH`（鍵ファイルのパス）・`ASC_KEY_ID`・`ASC_ISSUER_ID` から読む。

## アイコンとスプラッシュ

マークは、青い付箋に、のりしろの帯で黄色い付箋が貼られ、角がめくれる絵。ソースは `assets/icon/*.svg`（`icon-light`、同じ絵を暗い地に置いた `icon-dark`、灰色の濃淡だけの `icon-tinted`、背景を透明にしたスプラッシュ用の `splash-light`）。`npm run icons`（`scripts/icons.mjs`、開発用依存 `@resvg/resvg-js`）が同じ場所に 1024×1024 の PNG を作る。何度実行しても同じバイト列になる。本体のアイコンは `app.json` の `ios.icon`（ライト・ダーク・tinted）、スプラッシュは `expo-splash-screen` のプラグイン設定で、ライトのみ、背景色はテーマの `paper`（`#FFFFFF`）に合わせる。共有拡張のアイコンは本体のものを使う。SVG を直したら `npm run icons` を実行して PNG もコミットする。

## 共有の仕組み

共有拡張（`targets/share/`、Swift）が URL を App Group `group.com.yjn279.mitakke` の `inbox/<UUID>.json` に1件1ファイルで書く。拡張は画面を持たない（`NSExtensionRequestHandling`）。保存の結果は触覚で知らせ、共有シートはそのまま閉じる。ビューコントローラの拡張だと、iOS が出す不透明な土台が閉じるときに画面を覆って滑るため。保存に失敗したときの文言は出ない。

```json
{"id": "<UUID 小文字>", "url": "https://…", "text": "共有テキスト または null", "savedAt": "2026-11-28T09:15:00.000Z"}
```

本体は起動時と前面に戻るたびに inbox を読み、検証できたものを SQLite に登録してからファイルを消す。検証に通らないファイルは残し、理由をホームに表示する。

## 入力欄

ホーム最上部の入力欄は検索と追加を兼ねる。`http://` か `https://` で始まるホスト付きの URL なら「保存」を出し、それ以外は検索語として即時に絞り込む（空白で区切った語をすべて含む項目。3文字以上は FTS5 trigram、2文字以下は LIKE）。同じ正規化 URL（`src/lib/url.ts`）の再保存は新しい項目を作らず、保存日時を更新する。共有の取り込みと手動追加は同じ登録処理（`saveItem`）を通る。

## メタデータとサムネイル

保存した項目は端末からページの提供元へ直接取りに行き、タイトル・発信者・説明文（検索専用）・サムネイルを記録する（`src/meta/`）。取得元は YouTube と X が oEmbed、Instagram と Web が OGP（Twitter カード、`<title>` の順）。TikTok は通信せず、発信者を URL の `@handle` から、タイトルを共有テキストから得る（短縮 URL だけはリダイレクト先を知るために1回取得する）。発信者は X と TikTok が URL の `@handle`。`http` の URL は取得のときだけ `https` に上げる（保存する URL は変えない）。応答は `Content-Type`（HTML か JSON）と大きさ（本文は2MBまで）を確かめ、読める文字コードは UTF-8 だけ。それ以外の文字コード（Shift_JIS・EUC-JP など）は、化けた値を残さず失敗にする。

状態は `pending`（取得待ち）・`ok`・`failed`・`retry`。HTTP エラー（5xx と 429 以外）、対象外の種類・大きすぎる・読めない文字コードの応答、主な取得元にタイトルが無い、サムネイルの保存の失敗のどれかで `failed` になり、一覧に「情報を取得できませんでした」と出る。通信の不通、時間切れ、HTTP 5xx・429 は `retry` になり、一覧に「情報の取得は、あとでやり直します」と出る。どちらもそれまでに取れた値は残す。取得は1件10秒で通信を中断し、同時に3件まで、本文は2MBまで（`src/meta/limits.ts`）。項目の追加のたびに `pending` を、起動時と前面に戻ったときに `pending` と `retry` を取得する。`failed` は同じ URL が再保存されたときに取り直す。サムネイルはアプリの Documents の `thumbnails/` に保存する（DB にはファイル名だけ）。

取得の結果を保存するとき、サイト名も `items.site` に記録する（`src/lib/site.ts`）。YouTube・X・TikTok・Instagram は固定の名前、それ以外は Web ページの `og:site_name`（`twitter:site` は使わない）、無ければドメインから決めた名前（`www.example.com` と `blog.example.co.jp` はどちらも `Example`）で、24 文字で打ち切る。取得の成功・失敗を問わず記録する。`site` が空の項目（取得前、または以前から保存してあるもの）は、`siteLabel` がプラットフォームとドメインから同じ規則で名前を決める。

DB のスキーマは `src/db/sql.ts` の1か所にある。スキーマを変えるときは、既存の DB を開ける移行処理を書く（`CREATE TABLE IF NOT EXISTS` は既存の表の変更を黙って飛ばす）。`site` 列は `prepareDb`（`src/db/index.ts`）が、列が無い DB にだけ `ALTER TABLE` で足す。失敗は握りつぶさず、そのまま表面化させる。

## 一覧

カードは高さが内容で決まる2列に並ぶ（全体で1つのスクロール）。サムネイルのある項目は写真のシール、無い項目（取得待ちと、写真の大きさが読めない項目を含む）は白いメモで、写真の高さは画像の縦横比（1:2〜3:1 に収める）、メモの高さはタイトルの長さ（6行まで）で決まる。縦横比は保存済みの画像ファイルの先頭だけを読んで求め（`src/lib/imageSize.ts`、`src/meta/imageRatio.ts`。列は足さない）、写真は列の幅に縮めて読み込む。カードは並び順に1枚ずつ、その時点で低い方の列（同じなら左）へ振り分け、高さは中身から推定する（`src/lib/masonry.ts`）。傾きは並び順の通し番号で決まる。各カードにはタイトル（無ければ共有テキスト、それも無ければドメイン）、サイト名の札、発信者（無ければドメイン）と保存日を出し、取得に失敗したものとやり直し待ちのものは小さく一文を添える。カードを長押しするとメニューに「削除」と「キャンセル」が出て、「削除」を選ぶと項目・検索の索引・サムネイルのファイルが消える（`src/db/index.ts` の `deleteItem`）。0件のときは共有の仕方と URL の貼り付けを案内し、検索で0件のときは「見つかりませんでした」だけを出す。見た目はライトだけ（白い紙に色のシールが乗るデザイン）で、端末の外観に従わない。色・影・角丸・傾き・書体・文字サイズ・余白は `src/theme/` だけで定義する。
入力欄とエラーの文言の下に、保存した項目に含まれるサイトの札の列を横スクロールで並べる（保存した項目が1件以上あるとき。先頭は「すべて」、続けて項目の多い順、同数は名前順。札はサイトの色の点と名前）。1つだけ選べて、カードとつながりの両方が、そのサイトの項目だけになり、検索語とは両方に一致するものを出す。サイトは大文字小文字と前後の空白を無視した名前で同じかどうかを決め、表示する綴りは最も新しい項目のもの。選んだサイトの項目が無くなると「すべて」に戻り、選択は起動のたびに「すべて」になる。検索の SQL は変えず、取り出した項目に対して絞り込む（`src/lib/siteFilter.ts`、`src/components/SiteFilter.tsx`）。

## つながり

ホーム最上段の見方の切り替えボタンで、一覧と「つながり」を行き来する。入力欄は両方で共有する。つながりは保存した項目を小さな点、ハブを大きな点で描き、項目とハブを線でつなぐ（Skia）。ハブはプラットフォーム（いつも作る。すべての項目をつなぐ）、発信者（同じプラットフォームの同じ発信者が2件以上のときだけ）、ドメイン（Web の項目で同じドメインが2件以上のときだけ）。配置は `d3-force` で、項目の構成が変わったときだけ決まった回数で計算し、前回の位置から始める（配置は見方を切り替えても保たれ、つながりを開いている間だけ計算する）。最初は、配置を画面の縦横比に合わせて縦に引き伸ばしたうえで、全体が画面に収まるように合わせ（拡大率には上限がある）、ドラッグで動かし（指と同じ距離だけ動く。ゆっくり離すと滑らずその場で止まる）、ピンチで拡大・縮小する（範囲に上下限があり、動かしても再計算しない。操作は UI スレッドで処理する）。項目をタップすると小さなカードが出て、カードをタップすると元の投稿を開く。ハブをタップするとつながる項目が浮かび、何もない所をタップすると戻る。入力欄の検索語に一致した項目とそのハブが濃く、ほかは薄くなる（配置は変えない）。ラベルはプラットフォームのハブを必ず、ほかはつながりの多い順に、重ならない範囲で出し、拡大すると増える。0件のときは一覧と同じ空の状態を出す。組み立て・配置・画面合わせ・ラベルの選択は `src/graph/` の純粋な関数、描画は `src/components/GraphView.tsx`、配置の保持は `src/components/useGraphLayout.ts`、項目のカードは `src/components/ItemCard.tsx`。当たり判定と強調する集合は `src/graph/pick.ts`。

## 表示名と言語

表示名の正は `locales/ja.json`（のりしろ）と `locales/en.json`（Norishiro）。本体の表示名は `app.json` の `locales` から、共有拡張の表示名は `plugins/with-extension-display-names.js` が prebuild の中で同じファイルから作る（`targets/share/*.lproj` は生成物で、コミットしない）。共有拡張には Xcode のデバッグ用 dylib（`share.debug.dylib`・`__preview.dylib`）を入れない（`plugins/with-extension-no-debug-dylib.js`）。

## オンボーディング

初めて開いたときだけ、3画面（各1文。1画面目には共有シートに見当たらないときの補足）を横にめくって読む。最後の画面の「はじめる」を押すと完了を `expo-sqlite/kv-store` の `onboarded` に記録してホームへ進む。次の起動からは出ない。表示の切り替えは `src/app/_layout.tsx`、画面は `src/components/Onboarding.tsx`。データを消す（アプリを入れ直す）と再び出る。

## 情報

ホーム最上段の情報ボタン（一覧とつながりの両方から届く）でシートを開く。共有シートへの追加方法の3手順、プライバシーポリシーとサポートへのリンク（端末の言語が日本語なら日本語版、それ以外は英語版。URL は `src/lib/links.ts`、公開ページは `docs/`）、バージョン（`app.json` の `version`）を載せる。シートは `src/components/AboutSheet.tsx`。

## 公開ページとストア情報

公開ページは GitHub Pages で `docs/` から配信する素の HTML（`docs/.nojekyll`）。日本語は `docs/privacy/`・`docs/support/`、英語は `docs/en/privacy/`・`docs/en/support/`（アプリの情報シートが開く URL と同じ、`src/lib/links.ts`）。プライバシーポリシーの記載はアプリの動作（端末内だけに保存、ページ提供元への直接の取得だけが外への通信）に合わせる。動作を変えたら一緒に直す。

ストアの掲載情報は `store.config.json`（EAS Metadata。`eas metadata:lint` で検証）。審査用の連絡先は公開リポジトリに置かない。

スクリーンショットは `store/apple/screenshot/<ja|en-US>/<APP_IPHONE_67|APP_IPHONE_61>/01.png` から4枚ずつ置き、シミュレータ用ビルドを iPhone 17 Pro Max（6.9 インチ）と 6.3 インチの機種で撮影して作る。

プライバシーマニフェストは、本体を `app.json` の `ios.privacyManifests`（追跡なし・収集なし）から prebuild が作り、ライブラリが使う API の申告は pod install のときの集約が足す。共有拡張は理由の申告が必要な API を使わないので、独自のマニフェストを持たない。

## ディレクトリ構成

```
src/app/        ルート（ホーム。初回だけオンボーディングを先に出す）
src/components/ 2列のカード（長押しで削除）・サイトの札の列・プラットフォームのアイコン・空の状態・オンボーディング・情報シート・つながりの描画と操作・項目のカード
src/graph/      つながりの組み立て・配置・画面合わせ・ズームと移動の範囲・当たり判定・強調する集合・ラベルの選択（純粋な関数）
src/db/         SQLite のスキーマ・登録・検索・削除
src/inbox/      inbox の検証と取り込み
src/i18n/       日英の文言と言語の選び方（`src/` で日本語を書くのはここだけ。コメントとテスト名は英語、日本語のテストデータは `\u` エスケープ）
src/lib/        純粋な関数（URL の判定と正規化、日付、ID、タイトル、サイト名、サイトでの絞り込み、カードの高さの推定と2列への振り分け、画像の大きさの読み取り、エラーの出どころ、公開ページの URL）
src/meta/       メタデータの抽出・取得の流れ・サムネイルの保存
src/theme/      色・余白・文字サイズ
targets/share/  共有拡張（Swift）
plugins/        config plugin（共有拡張の表示名、デバッグ用 dylib の除外）
locales/        表示名
assets/icon/    アイコンとスプラッシュのマーク（SVG と PNG）
scripts/        アイコンの書き出し
docs/           公開ページ（プライバシーポリシー・サポート、日英）
store.config.json  ストアの掲載情報（EAS Metadata）
```
