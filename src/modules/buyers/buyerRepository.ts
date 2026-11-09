import { getDatabase, initDatabase } from "../../storage/database";
import { InvoiceDraftInput } from "../../models/invoiceDraft";
import { mapInvoiceInputToSavedBuyer } from "./buyerMapper";
import { SavedBuyer } from "./buyer.types";

async function sqlAll<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const db = getDatabase();
  return db.getAllAsync(sql, ...params) as Promise<T[]>;
}

async function getFirst<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const db = getDatabase();
  return db.getFirstAsync(sql, ...params) as Promise<T | null>;
}

async function run(sql: string, params: any[] = []): Promise<any> {
  const db = getDatabase();
  return db.runAsync(sql, ...params);
}

export async function initBuyersTable(): Promise<void> {
  await initDatabase();

  // In development, seed the DB with sample buyers if table is empty.
  try {
    const db = getDatabase();
    const rowRaw = await db.getFirstAsync(`SELECT COUNT(*) AS cnt FROM buyers`);
    const row = rowRaw as { cnt: number } | null;
    const count = (row && (row as any).cnt) || 0;
    if (__DEV__ && count === 0) {
      await seedSampleBuyers(10);
    }
  } catch (err) {
    // ignore seeding errors in init
    console.warn('initBuyersTable seed check error', err);
  }
}

export async function seedSampleBuyers(count = 10): Promise<void> {
  const db = getDatabase();
  const now = new Date().toISOString();

  await db.withExclusiveTransactionAsync(async (txn: any) => {
    for (let i = 1; i <= count; i++) {
      const isCorp = i % 2 === 0;
      const vknTckn = isCorp
        ? String(1000000000 + i).padStart(10, "0")
        : String(10000000000 + i).padStart(11, "0");
      const id = `dev-${Date.now()}-${i}`;
      const displayName = isCorp ? `Demo Corp ${i}` : `Demo Person ${i}`;
      const type = isCorp ? "corporate" : "person";

      await txn.runAsync(
        `INSERT INTO buyers (
            id, vknTckn, type, displayName, aliciUnvan, aliciAdi, aliciSoyadi,
            vergiDairesi, adres, mahalleSemtIlce, sehir, ulke, tel, eposta, websitesi,
            useCount, lastUsedAt, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          vknTckn,
          type,
          displayName,
          isCorp ? `${displayName} Ltd.` : null,
          isCorp ? null : `Name${i}`,
          isCorp ? null : `Surname${i}`,
          isCorp ? `Vergi${i}` : null,
          `Address ${i}`,
          `Mahalle ${i}`,
          `Sehir ${i}`,
          `Turkiye`,
          `+90${700000000 + i}`,
          `demo${i}@example.com`,
          isCorp ? `https://democorp${i}.example` : null,
          1,
          now,
          now,
          now,
        ]
      );
    }
  });
}

export async function upsertBuyerFromInvoiceInput(
  input: InvoiceDraftInput
): Promise<void> {
  const candidate = mapInvoiceInputToSavedBuyer(input);
  if (!candidate.vknTckn) return;

  const db = getDatabase();

  await db.withExclusiveTransactionAsync(async (txn: any) => {
    const existingRaw = await txn.getFirstAsync(
      `SELECT id, useCount FROM buyers WHERE vknTckn = ? LIMIT 1`,
      candidate.vknTckn
    );
    const existing = existingRaw as { id: string; useCount: number } | null;

    const now = new Date().toISOString();

    if (existing) {
      const newUseCount = (existing.useCount || 0) + 1;
      await txn.runAsync(
        `UPDATE buyers SET
            type = ?,
            displayName = ?,
            aliciUnvan = ?,
            aliciAdi = ?,
            aliciSoyadi = ?,
            vergiDairesi = ?,
            adres = ?,
            mahalleSemtIlce = ?,
            sehir = ?,
            ulke = ?,
            tel = ?,
            eposta = ?,
            websitesi = ?,
            useCount = ?,
            lastUsedAt = ?,
            updatedAt = ?
          WHERE vknTckn = ?`,
        [
          candidate.type,
          candidate.displayName,
          candidate.aliciUnvan,
          candidate.aliciAdi,
          candidate.aliciSoyadi,
          candidate.vergiDairesi,
          candidate.adres,
          candidate.mahalleSemtIlce,
          candidate.sehir,
          candidate.ulke,
          candidate.tel,
          candidate.eposta,
          candidate.websitesi,
          newUseCount,
          now,
          now,
          candidate.vknTckn,
        ]
      );
    } else {
      await txn.runAsync(
        `INSERT INTO buyers (
            id, vknTckn, type, displayName, aliciUnvan, aliciAdi, aliciSoyadi,
            vergiDairesi, adres, mahalleSemtIlce, sehir, ulke, tel, eposta, websitesi,
            useCount, lastUsedAt, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          candidate.id,
          candidate.vknTckn,
          candidate.type,
          candidate.displayName,
          candidate.aliciUnvan,
          candidate.aliciAdi,
          candidate.aliciSoyadi,
          candidate.vergiDairesi,
          candidate.adres,
          candidate.mahalleSemtIlce,
          candidate.sehir,
          candidate.ulke,
          candidate.tel,
          candidate.eposta,
          candidate.websitesi,
          candidate.useCount,
          candidate.lastUsedAt,
          candidate.createdAt,
          candidate.updatedAt,
        ]
      );
    }
  });
}

export async function searchBuyers(query: string, limit = 20): Promise<SavedBuyer[]> {
  if (!query) return [];
  const like = `%${query.trim()}%`;
  const items = await sqlAll<SavedBuyer>(
    `SELECT * FROM buyers WHERE vknTckn LIKE ? OR displayName LIKE ? ORDER BY lastUsedAt DESC LIMIT ?`,
    [like, like, limit]
  );
  return items;
}

export async function getRecentBuyers(limit = 10): Promise<SavedBuyer[]> {
  const items = await sqlAll<SavedBuyer>(
    `SELECT * FROM buyers ORDER BY lastUsedAt DESC LIMIT ?`,
    [limit]
  );
  return items;
}

export async function deleteBuyer(id: string): Promise<void> {
  await run(`DELETE FROM buyers WHERE id = ?`, [id]);
}

export async function clearBuyers(): Promise<void> {
  await run(`DELETE FROM buyers`, []);
}
