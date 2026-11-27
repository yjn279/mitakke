import locale from '../../locales/ja.json';

const name = locale.CFBundleDisplayName;

export const ja = {
  name,
  appGroupUnavailable: '共有の保存場所にアクセスできません',
  importFailed: (reason: string) => `共有された項目を取り込めませんでした（${reason}）`,
  openFailed: (reason: string) => `開けませんでした（${reason}）`,
};
