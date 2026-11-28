/** The title shown for an item: title, then shared text, then domain. */
export function displayTitle(item: { title: string; text: string; domain: string }): string {
  return [item.title, item.text, item.domain].map((value) => value.trim()).find((value) => value !== '') ?? '';
}
