export type Lang = 'ja' | 'en';

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 今年なら月日だけ、それ以外は年も付ける。端末の現在時刻 now は呼び出し側が渡す。 */
export function formatSavedDate(savedAt: number, now: number, lang: Lang): string {
  const date = new Date(savedAt);
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const sameYear = year === new Date(now).getFullYear();
  if (lang === 'ja') {
    return `${sameYear ? '' : `${year}年`}${month + 1}月${day}日`;
  }
  return `${MONTHS_EN[month]} ${day}${sameYear ? '' : `, ${year}`}`;
}
