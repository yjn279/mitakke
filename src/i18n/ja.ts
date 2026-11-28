import locale from '../../locales/ja.json';
import type { InboxError } from '../inbox/parse';

const name = locale.CFBundleDisplayName;

export const ja = {
  name,
  searchPlaceholder: '検索、または URL を貼り付け',
  save: '保存',
  delete: '削除',
  noMatches: '見つかりませんでした',
  viewList: '一覧',
  viewConnections: 'つながり',
  fetchFailed: '情報を取得できませんでした',
  fetchRetry: '情報の取得は、あとでやり直します',
  emptyShare: `どのアプリでも、共有ボタンから${name}を選ぶと、ここに残ります。`,
  emptyPaste: '上の欄に URL を貼り付けて追加することもできます。',
  onboarding: {
    pages: [
      `気になったら、共有ボタンから${name}へ。`,
      'どのアプリで見たものも、ここでまとめて探せる。',
      'タップすれば、元の投稿にもどれる。',
    ],
    shareHint: '見当たらないときは、共有シートのアプリの列の最後にある「その他」から追加できます。',
    start: 'はじめる',
  },
  close: '閉じる',
  about: {
    title: '情報',
    shareHeading: '共有シートに追加するには',
    steps: [
      'どのアプリでも共有ボタンをタップします。',
      'アプリの列の最後にある「その他」をタップします。',
      `「編集」をタップし、${name}を追加します。`,
    ],
    privacy: 'プライバシーポリシー',
    support: 'サポート',
    version: 'バージョン',
  },
  appGroupUnavailable: '共有の保存場所にアクセスできません',
  importFailed: (reason: string) => `共有された項目を取り込めませんでした（${reason}）`,
  openFailed: (reason: string) => `開けませんでした（${reason}）`,
  inboxError: {
    jsonSyntax: 'JSON として読めません',
    notObject: 'オブジェクトではありません',
    idInvalid: 'id が小文字の UUID ではありません',
    urlMissing: 'url がありません',
    urlUnreadable: 'url が URL として読めません',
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
