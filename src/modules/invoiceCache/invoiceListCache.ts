import * as Crypto from "expo-crypto";

import { USE_TEST_ENV } from "../../config/env";
import type { GibDocument } from "../../models/gibDocument";
import { getDatabase } from "../../storage/database";
import { oncePerDatabase } from "../../storage/tables";

/**
 * Bu ayın son görülen fatura listesi. Uygulama açılınca GİB cevap verene kadar
 * bu gösterilir. Yedeğe girmez; çıkışta ve uzaktan silmede silinir.
 */
export type CachedInvoiceList = { documents: GibDocument[]; savedAt: string };

const ROW_ID = USE_TEST_ENV ? "test" : "prod";

const ensureTable = oncePerDatabase(async (db) => {
  await db.runAsync(`CREATE TABLE IF NOT EXISTS invoice_list_cache (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL)`);
});

/** Başka hesapla girilince önceki hesabın listesi görünmesin. */
const ownerOf = (username: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `fatura-listesi:${username}`);

/** `month`: "YYYY-AA". Ay veya hesap farklıysa null. */
export async function readInvoiceListCache(username: string, month: string): Promise<CachedInvoiceList | null> {
  if (!username) return null;
  await ensureTable();
  const row = (await getDatabase().getFirstAsync(`SELECT json FROM invoice_list_cache WHERE id = ?`, ROW_ID)) as {
    json?: string;
  } | null;
  if (!row?.json) return null;
  try {
    const saved = JSON.parse(row.json);
    if (saved?.month !== month || saved.owner !== (await ownerOf(username))) return null;
    return Array.isArray(saved.documents) ? { documents: saved.documents, savedAt: String(saved.savedAt) } : null;
  } catch {
    return null;
  }
}

export async function writeInvoiceListCache(
  username: string,
  month: string,
  documents: GibDocument[],
  now: Date = new Date()
): Promise<void> {
  if (!username) return;
  await ensureTable();
  const owner = await ownerOf(username);
  await getDatabase().runAsync(
    `INSERT OR REPLACE INTO invoice_list_cache (id, json) VALUES (?, ?)`,
    ROW_ID,
    JSON.stringify({ month, owner, savedAt: now.toISOString(), documents })
  );
}

export async function clearInvoiceListCache(): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync(`DELETE FROM invoice_list_cache`);
}
