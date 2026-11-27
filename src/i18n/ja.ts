import locale from '../../locales/ja.json';

const name = locale.CFBundleDisplayName;

export const ja = {
  name,
  searchPlaceholder: '検索、または URL を貼り付け',
  save: '保存',
  noMatches: '見つかりませんでした',
  fetchFailed: '情報を取得できませんでした',
  appGroupUnavailable: '共有の保存場所にアクセスできません',
  importFailed: (reason: string) => `共有された項目を取り込めませんでした（${reason}）`,
  openFailed: (reason: string) => `開けませんでした（${reason}）`,
};
