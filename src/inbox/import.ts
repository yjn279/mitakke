import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Directory, Paths, type File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { saveItem } from '../db';
import { strings } from '../i18n';
import { isInboxFileName, parseInboxEntry, type InboxEntry } from './parse';

const APP_GROUP = 'group.com.yjn279.mitakke';

export type ImportReport = {
  imported: number;
  /** Files that could not be imported, with the reason. The files are kept. */
  failures: string[];
};

let running: Promise<ImportReport> | null = null;

/** Registers the items the share extension put in the App Group inbox. Never runs twice at once. */
export function importInbox(db: SQLiteDatabase): Promise<ImportReport> {
  running ??= run(db).finally(() => {
    running = null;
  });
  return running;
}

async function run(db: SQLiteDatabase): Promise<ImportReport> {
  // Expo Go has no App Group, so the import itself is disabled.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return { imported: 0, failures: [] };
  }
  const container = Paths.appleSharedContainers[APP_GROUP];
  if (!container) throw new Error(strings.appGroupUnavailable);

  const inbox = new Directory(container, 'inbox');
  if (!inbox.exists) return { imported: 0, failures: [] };

  const report: ImportReport = { imported: 0, failures: [] };
  const entries: { file: File; entry: InboxEntry }[] = [];
  for (const file of inbox.list()) {
    if (file instanceof Directory || !isInboxFileName(file.name)) continue;
    try {
      const parsed = parseInboxEntry(await file.text());
      if (parsed.ok) {
        entries.push({ file, entry: parsed.entry });
      } else {
        const reason = strings.inboxError[parsed.error];
        report.failures.push(`${file.name}: ${reason}${parsed.detail ? ` (${parsed.detail})` : ''}`);
      }
    } catch (e) {
      report.failures.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Oldest first, so that the newest share is the one that remains for the same URL.
  entries.sort((a, b) => a.entry.savedAt - b.entry.savedAt);
  for (const { file, entry } of entries) {
    try {
      await saveItem(db, { id: entry.id, url: entry.url, text: entry.text ?? '', savedAt: entry.savedAt });
      file.delete();
      report.imported += 1;
    } catch (e) {
      report.failures.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return report;
}
