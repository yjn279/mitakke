import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Directory, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { insertItem } from '../db';
import { strings } from '../i18n';
import { isInboxFileName, parseInboxEntry } from './parse';

const APP_GROUP = 'group.com.yjn279.mitakke';

export type ImportReport = {
  imported: number;
  /** 取り込めなかったファイルと理由。ファイルは消さずに残す。 */
  failures: string[];
};

let running: Promise<ImportReport> | null = null;

/** 共有拡張が App Group の inbox に置いた項目を DB に登録する。同時に二重では走らない。 */
export function importInbox(db: SQLiteDatabase): Promise<ImportReport> {
  running ??= run(db).finally(() => {
    running = null;
  });
  return running;
}

async function run(db: SQLiteDatabase): Promise<ImportReport> {
  // Expo Go には App Group が無い。取り込みそのものを止める。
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
          report.failures.push(`${file.name}: ${parsed.error}`);
          continue;
        }
        const { id, url, text, savedAt } = parsed.entry;
        await insertItem(db, { id, url, text: text ?? '', savedAt });
        file.delete();
        report.imported += 1;
      } catch (e) {
        report.failures.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  return report;
}
