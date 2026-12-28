import { inWriteQueue } from "../../storage/writeQueue";
import { getDatabase, initDatabase } from "../../storage/database";
import { InvoiceDraftInput } from "../../models/invoiceDraft";
import { firmToBuyer } from "../firms/firmBuyer";
import { firmsByIds, initFirmTables, listFirmNames } from "../firms/firmDb";
import { firmIdOf } from "../firms/firmRules";
import { BuyerNames, mapInvoiceInputToSavedBuyer, matchesBuyerQuery } from "./buyerMapper";
import { SavedBuyer, SavedInvoiceTemplate } from "./buyer.types";

export { matchesBuyerQuery };

async function sqlAll<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const db = getDatabase();
  return db.getAllAsync(sql, ...params) as Promise<T[]>;
}

async function run(sql: string, params: any[] = []): Promise<any> {
  const db = getDatabase();
  return db.runAsync(sql, ...params);
}

function parseLastInvoice(raw?: string | null): SavedInvoiceTemplate | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SavedInvoiceTemplate;
    if (parsed && Array.isArray(parsed.lines)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function hydrateBuyer(row: SavedBuyer): SavedBuyer {
  return {
    ...row,
    lastInvoice: parseLastInvoice(row.lastInvoiceJson),
  };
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
    console.warn("initBuyersTable seed check error", err);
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
            useCount, lastUsedAt, createdAt, updatedAt, lastInvoiceJson
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          null,
        ]
      );
    }
  });
}

export async function upsertSavedBuyer(candidate: SavedBuyer): Promise<void> {
  if (!candidate.vknTckn) return;

  const db = getDatabase();
  const invoiceJson =
    candidate.lastInvoiceJson ??
    (candidate.lastInvoice ? JSON.stringify(candidate.lastInvoice) : null);

  await inWriteQueue(async () => {
    const existingRaw = await db.getFirstAsync(
      `SELECT id, useCount, lastInvoiceJson FROM buyers WHERE vknTckn = ? LIMIT 1`,
      candidate.vknTckn
    );
    const existing = existingRaw as {
      id: string;
      useCount: number;
      lastInvoiceJson?: string | null;
    } | null;

    const now = new Date().toISOString();

    if (existing) {
      const newUseCount = (existing.useCount || 0) + 1;
      const nextInvoiceJson = invoiceJson ?? existing.lastInvoiceJson ?? null;
      await db.runAsync(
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
            updatedAt = ?,
            lastInvoiceJson = ?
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
          nextInvoiceJson,
          candidate.vknTckn,
        ]
      );
    } else {
      await db.runAsync(
        `INSERT INTO buyers (
            id, vknTckn, type, displayName, aliciUnvan, aliciAdi, aliciSoyadi,
            vergiDairesi, adres, mahalleSemtIlce, sehir, ulke, tel, eposta, websitesi,
            useCount, lastUsedAt, createdAt, updatedAt, lastInvoiceJson
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          invoiceJson,
        ]
      );
    }
  });
}

export async function upsertBuyerFromInvoiceInput(
  input: InvoiceDraftInput
): Promise<void> {
  const candidate = mapInvoiceInputToSavedBuyer(input);
  await upsertSavedBuyer(candidate);
}

/**
 * Türkçe büyük/küçük harf duyarsız alıcı araması (VKN/TCKN, unvan, ad, soyad).
 * SQLite'ın LIKE operatörü İ/ı/Ş/ş harflerinde duyarsız çalışmadığı için
 * kayıtlar JS tarafında tr-TR ile süzülür. Önce kayıtlı alıcılar, sonra
 * faturalardan aktarılan firmalar gelir; aynı numarada kayıtlı alıcı kalır.
 *
 * Her harfte çalıştığı için önce yalnız ad ve numaralar okunur; adres ve son
 * fatura kalemleri sadece gösterilecek birkaç kayıt için alınır.
 */
export async function searchBuyers(query: string, limit = 20): Promise<SavedBuyer[]> {
  if (!query || !query.trim()) return [];
  const all = await sqlAll<BuyerNames & { id: string }>(
    `SELECT id, vknTckn, displayName, aliciUnvan, aliciAdi, aliciSoyadi FROM buyers ORDER BY lastUsedAt DESC`
  );
  const ids = all.filter((buyer) => matchesBuyerQuery(buyer, query)).slice(0, limit).map((buyer) => buyer.id);
  const matches = await buyersByIds(ids);
  if (matches.length >= limit) return matches;

  const known = new Set(all.map((buyer) => firmIdOf(buyer.vknTckn, buyer.displayName)));
  const firms = await searchFirms(query, known, limit - matches.length);
  return [...matches, ...firms];
}

export async function getBuyerByNumber(vknTckn: string): Promise<SavedBuyer | null> {
  const [row] = await sqlAll<SavedBuyer>(`SELECT * FROM buyers WHERE vknTckn = ? LIMIT 1`, [vknTckn]);
  return row ? hydrateBuyer(row) : null;
}

async function buyersByIds(ids: string[]): Promise<SavedBuyer[]> {
  if (ids.length === 0) return [];
  const rows = await sqlAll<SavedBuyer>(`SELECT * FROM buyers WHERE id IN (${ids.map(() => "?").join(", ")})`, ids);
  return ids
    .map((id) => rows.find((row) => row.id === id))
    .filter((row): row is SavedBuyer => Boolean(row))
    .map(hydrateBuyer);
}

/** Firmalar okunamazsa kayıtlı alıcı araması yine çalışsın. */
async function searchFirms(query: string, known: Set<string>, limit: number): Promise<SavedBuyer[]> {
  try {
    await initFirmTables();
    const ids = (await listFirmNames())
      .filter((firm) => !known.has(firm.id) && matchesBuyerQuery(firmToBuyer({ firm, addresses: [] }), query))
      .slice(0, limit)
      .map((firm) => firm.id);
    return (await firmsByIds(ids)).map(firmToBuyer);
  } catch (err) {
    console.warn("firmalar okunamadı", err);
    return [];
  }
}

/** Kayıtlı alıcıların ve faturalardan gelen firmaların adları, en son kullanılan önce. */
export async function listBuyerNames(): Promise<string[]> {
  await initDatabase();
  await initFirmTables();
  const buyers = await sqlAll<{ displayName: string }>(`SELECT displayName FROM buyers ORDER BY lastUsedAt DESC`);
  const firms = await listFirmNames();
  return [...buyers.map((b) => b.displayName), ...firms.map((f) => f.ad)];
}

export async function getRecentBuyers(limit = 10): Promise<SavedBuyer[]> {
  const items = await sqlAll<SavedBuyer>(
    `SELECT * FROM buyers ORDER BY lastUsedAt DESC LIMIT ?`,
    [limit]
  );
  return items.map(hydrateBuyer);
}

export async function deleteBuyer(id: string): Promise<void> {
  await run(`DELETE FROM buyers WHERE id = ?`, [id]);
}

export async function clearBuyers(): Promise<void> {
  await run(`DELETE FROM buyers`, []);
}
