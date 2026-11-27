import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Directory, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { saveItem } from '../db';
import { strings } from '../i18n';
import { isInboxFileName, parseInboxEntry } from './parse';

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
  for (const file of inbox.list()) {
    if (!(file instanceof Directory) && isInboxFileName(file.name)) {
      try {
        const parsed = parseInboxEntry(await file.text());
        if (!parsed.ok) {
          const reason = strings.inboxError[parsed.error];
          report.failures.push(`${file.name}: ${reason}${parsed.detail ? ` (${parsed.detail})` : ''}`);
          continue;
        }
        const { id, url, text, savedAt } = parsed.entry;
        await saveItem(db, { id, url, text: text ?? '', savedAt });
        file.delete();
        report.imported += 1;
      } catch (e) {
        report.failures.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  return report;
}
