import * as SQLite from "expo-sqlite";

export const DB_NAME = "gib_app.db";
let db: any = null;

export async function initDatabase(): Promise<void> {
  if (!db) {
    db = await SQLite.openDatabaseAsync(DB_NAME);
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
  }
}

export function getDatabase(): any {
  if (!db) {
    throw new Error("Database has not been initialized. Call initDatabase() first.");
  }
  return db;
}
