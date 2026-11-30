import locale from '../../locales/ja.json';
import type { InboxError } from '../inbox/parse';

const name = locale.CFBundleDisplayName;

export const ja = {
  name,
  searchPlaceholder: '検索、またはリンクを貼り付け',
  save: '保存',
  delete: '削除',
  cancel: 'キャンセル',
  siteAll: 'すべて',
  siteFilterLabel: 'サイトで絞り込む',
  sortLabel: '並べ替え',
  sortNewest: '新しい順',
  sortOldest: '古い順',
  sortTitle: 'タイトル順',
  noMatches: '見つかりませんでした',
  viewCards: 'カード',
  viewConnections: 'つながり',
  fetchFailed: '情報を取得できませんでした',
  fetchRetry: '情報の取得は、あとでやり直します',
  emptyShare: `どのアプリでも、共有ボタンから${name}を選ぶと、ここに残ります。`,
  emptyPaste: 'リンクを上の欄に貼っても追加できます',
  onboarding: {
    pages: [
      `気になったら、共有ボタンから${name}へ。`,
      'どのアプリで見たものも、ここでまとめて探せる。',
      'タップすれば、元の投稿にもどれる。',
    ],
    shareHint: '見当たらないときは、「共有」のアプリの列の最後にある「その他」から追加できます。',
    start: 'はじめる',
  },
  close: '閉じる',
  about: {
    title: '情報',
    shareHeading: `「共有」に${name}を出すには`,
    steps: [
      'どのアプリでも「共有」をタップ',
      'アプリの列の右はし「その他」をタップ',
      `「編集」で${name}の＋をタップ`,
    ],
    privacy: 'プライバシーポリシー',
    support: 'サポート',
    version: 'バージョン',
  },
  appGroupUnavailable: '共有の保存場所にアクセスできません',
  importFailed: (reason: string) => `共有された項目を取り込めませんでした（${reason}）`,
  openFailed: '開けませんでした',
  inboxError: {
    jsonSyntax: 'JSON として読めません',
    notObject: 'オブジェクトではありません',
    idInvalid: 'id が小文字の UUID ではありません',
    urlMissing: 'url がありません',
    urlUnreadable: 'url がリンクとして読めません',
    urlNotHttp: 'url が http / https ではありません',
    urlNoHost: 'url にホストがありません',
    textInvalid: 'text が文字列でも null でもありません',
    savedAtFormat: 'savedAt が ISO 8601（UTC）ではありません',
    savedAtUnreadable: 'savedAt が日時として読めません',
  } satisfies Record<InboxError, string>,
  platform: { youtube: 'YouTube', x: 'X', tiktok: 'TikTok', instagram: 'Instagram', web: 'Web' },
  /** 保存日。今年なら月日だけ、それ以外は年も付く。 */
  date: (year: number, month: number, day: number, withYear: boolean) =>
    `${withYear ? `${year}年` : ''}${month}月${day}日`,
  /** 行の読み上げ用に要素をつなぐ */
  joinLabel: (parts: string[]) => parts.join('、'),
};
