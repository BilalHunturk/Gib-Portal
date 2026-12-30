import * as SQLite from "expo-sqlite";
import { guardDatabaseClass } from "./releasedRetry";

export const DB_NAME = "gib_app.db";
let db: any = null;
let opening: Promise<void> | null = null;

/** Veritabanını bir kez açıp hazırlar; sonraki çağrılar aynı hazırlığı bekler. */
export function initDatabase(): Promise<void> {
  if (!opening) {
    opening = openAndPrepare().catch((err) => {
      opening = null;
      throw err;
    });
  }
  return opening;
}

async function openAndPrepare(): Promise<void> {
  if (!db) {
    guardDatabaseClass(SQLite.SQLiteDatabase);
    const opened = await SQLite.openDatabaseAsync(DB_NAME);
    try {
      // Yazmalar okumaları bekletmez ve belirgin biçimde hızlanır.
      await opened.execAsync("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
    } catch (err) {
      console.warn("WAL açılamadı", err);
    }
    db = opened;
  }

  try {
    const statement = await db.prepareAsync(
      `CREATE TABLE IF NOT EXISTS buyers (
          id TEXT PRIMARY KEY NOT NULL,
          vknTckn TEXT NOT NULL UNIQUE,
          type TEXT NOT NULL,
          displayName TEXT NOT NULL,
          aliciUnvan TEXT,
          aliciAdi TEXT,
          aliciSoyadi TEXT,
          vergiDairesi TEXT,
          adres TEXT,
          mahalleSemtIlce TEXT,
          sehir TEXT,
          ulke TEXT,
          tel TEXT,
          eposta TEXT,
          websitesi TEXT,
          useCount INTEGER NOT NULL DEFAULT 1,
          lastUsedAt TEXT NOT NULL,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          lastInvoiceJson TEXT
        );`
    );
    await statement.executeAsync();
    await statement.finalizeAsync();

    // Mevcut kurulumlarda lastInvoiceJson sütunu yoksa ekle.
    const cols = (await db.getAllAsync(`PRAGMA table_info(buyers)`)) as Array<{
      name?: string;
    }>;
    if (!cols.some((col) => col.name === "lastInvoiceJson")) {
      await db.runAsync(`ALTER TABLE buyers ADD COLUMN lastInvoiceJson TEXT`);
    }
  } catch (err: any) {
    console.warn("initDatabase error:", err);
    opening = null; // sonraki çağrı yeniden denesin
  }
}

export function getDatabase(): any {
  if (!db) {
    throw new Error("Database has not been initialized. Call initDatabase() first.");
  }
  return db;
}
