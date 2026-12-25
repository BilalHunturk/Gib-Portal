import { getDatabase, initDatabase } from "../../storage/database";
import { initAgendaTables } from "../agenda/agendaDb";
import { listCancelRequestEttns } from "../cancel/cancelRequestStore";
import { initFirmTables, mergeManualEdits } from "../firms/firmDb";
import { initOfferTables } from "../offer/offerDb";
import { initPlanTables } from "../plan/planDb";
import { initTreatmentTables } from "../treatment/treatmentDb";
import { APP_DATA_TABLES, AppDataFile, DOCUMENT_TABLES, SyncRow, mergeDeletedNumbers } from "./backupPlan";

/**
 * Drive yedeğinin telefondaki kayıtları: hangi dosya hangi sürümle yüklendi
 * (drive_sync) ve bağlantı durumu (drive_meta). Bu tablolar yedeğe girmez.
 */

const DELETED_NUMBERS_KEY = "silinenFormNolari";

export type DriveMeta = {
  email?: string;
  /** Son bağlanan hesap; aynı hesaba yeniden bağlanınca dosya kimlikleri korunur. */
  previousEmail?: string;
  connectedAt?: string;
  lastSuccessAt?: string;
  lastError?: string;
  lastErrorAt?: string;
  /** Bu telefonun yedek dosyasının adında kullanılır. */
  deviceId?: string;
  /** Hesap bağlandı ama Drive'daki yedek henüz tam alınmadı; alınmadan yükleme yapılmaz. */
  restorePending?: boolean;
};

let ready: Promise<void> | null = null;

export function ensureBackupTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await initDatabase();
      await initTreatmentTables();
      await listCancelRequestEttns(); // cancel_requests tablosunu oluşturur
      await initFirmTables();
      await initPlanTables();
      await initOfferTables();
      await initAgendaTables();
      const db = getDatabase();
      await db.runAsync(
        `CREATE TABLE IF NOT EXISTS drive_sync (key TEXT PRIMARY KEY NOT NULL, fileId TEXT NOT NULL, version TEXT NOT NULL, syncedAt TEXT NOT NULL)`
      );
      await db.runAsync(`CREATE TABLE IF NOT EXISTS drive_meta (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL)`);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export async function loadSyncRows(): Promise<Map<string, SyncRow>> {
  await ensureBackupTables();
  const rows = (await getDatabase().getAllAsync(`SELECT key, fileId, version, syncedAt FROM drive_sync`)) as SyncRow[];
  return new Map(rows.map((r) => [r.key, r]));
}

export async function saveSyncRow(row: SyncRow): Promise<void> {
  await ensureBackupTables();
  await getDatabase().runAsync(
    `INSERT OR REPLACE INTO drive_sync (key, fileId, version, syncedAt) VALUES (?, ?, ?, ?)`,
    row.key,
    row.fileId,
    row.version,
    row.syncedAt
  );
}

export async function deleteSyncRow(key: string): Promise<void> {
  await ensureBackupTables();
  await getDatabase().runAsync(`DELETE FROM drive_sync WHERE key = ?`, key);
}

export async function clearSyncRows(): Promise<void> {
  await ensureBackupTables();
  await getDatabase().runAsync(`DELETE FROM drive_sync`);
}

export async function getDriveMeta(): Promise<DriveMeta> {
  await ensureBackupTables();
  const row = (await getDatabase().getFirstAsync(`SELECT json FROM drive_meta WHERE id = ?`, "main")) as
    | { json?: string }
    | null;
  try {
    const parsed = row?.json ? JSON.parse(row.json) : null;
    return parsed && typeof parsed === "object" ? (parsed as DriveMeta) : {};
  } catch {
    return {};
  }
}

/** Okuma-değiştirme-yazma adımları üst üste binmesin (birinin yazdığını öbürü ezmesin). */
let metaQueue: Promise<unknown> = Promise.resolve();

export function updateDriveMeta(patch: Partial<DriveMeta> | null): Promise<DriveMeta> {
  const job = async (): Promise<DriveMeta> => {
    await ensureBackupTables();
    // Not: `{ ...(await x), ...patch }` biçimi Hermes'te 0 üretti; adımlar ayrı yazılır.
    const current = await getDriveMeta();
    const next: DriveMeta = patch === null ? {} : Object.assign({}, current, patch);
    await getDatabase().runAsync(
      `INSERT OR REPLACE INTO drive_meta (id, json) VALUES (?, ?)`,
      "main",
      JSON.stringify(next)
    );
    return next;
  };
  const result = metaQueue.then(job, job);
  metaQueue = result.catch(() => undefined);
  return result;
}

// ---- Uygulama verisi (firma, ilaçlar, ayarlar, alıcılar, iptal talepleri) ----

/** Veritabanında bir şey yazılınca değişen işaret. */
export type ChangeMark = {
  /** Ana bağlantının açılıştan beri değiştirdiği satır sayısı. */
  own: number;
  /** Başka bağlantı (firma aktarımının toplu yazması) yazınca değişen sürüm. */
  others: number;
};

export async function changeMark(): Promise<ChangeMark> {
  await ensureBackupTables();
  const db = getDatabase();
  const own = (await db.getFirstAsync(`SELECT total_changes() AS n`)) as { n: number };
  const others = (await db.getFirstAsync(`PRAGMA data_version`)) as { data_version: number };
  return { own: own.n, others: others.data_version };
}

async function tableColumns(table: string): Promise<string[]> {
  const cols = (await getDatabase().getAllAsync(`PRAGMA table_info(${table})`)) as Array<{ name?: string }>;
  return cols.map((c) => c.name).filter((n): n is string => Boolean(n));
}

export async function dumpAppData(): Promise<AppDataFile["tables"]> {
  await ensureBackupTables();
  const tables: AppDataFile["tables"] = {};
  for (const table of APP_DATA_TABLES) {
    if ((await tableColumns(table)).length === 0) continue;
    // Sıra sabit olsun ki içerik değişmedikçe aynı metin (aynı özet) çıksın.
    tables[table] = (await getDatabase().getAllAsync(`SELECT * FROM ${table} ORDER BY 1`)) as Record<string, unknown>[];
  }
  return tables;
}

/**
 * Yedekteki satırları ekler; telefonda zaten olan kayıtlar değişmez (teklif, risk
 * analizi ve ajandada yenisi kalır). Silinen form numaraları iki taraftan birleştirilir;
 * firmalarda elle yazılanlar korunur. Alınan teklif ve risk analizi sayısını döner.
 */
export async function restoreAppData(data: AppDataFile): Promise<number> {
  await ensureBackupTables();
  const db = getDatabase();
  let documents = 0;
  for (const table of APP_DATA_TABLES) {
    const rows = data.tables[table];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const known = new Set(await tableColumns(table));
    const isDocument = DOCUMENT_TABLES.includes(table);
    for (const row of rows) {
      if (table === "app_settings" && row.key === DELETED_NUMBERS_KEY) continue;
      const cols = Object.keys(row).filter((c) => known.has(c));
      if (cols.length === 0) continue;
      const values = `INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
      const result = await db.runAsync(
        isDocument
          ? `INSERT ${values} ON CONFLICT(id) DO UPDATE SET json = excluded.json, updatedAt = excluded.updatedAt
               WHERE excluded.updatedAt > ${table}.updatedAt`
          : `INSERT OR IGNORE ${values}`,
        ...cols.map((c) => (row[c] === undefined ? null : row[c]))
      );
      if (isDocument && !table.startsWith("agenda_")) documents += Number(result.changes);
    }
  }

  await mergeManualEdits(data.tables.firms, data.tables.firm_addresses);

  const incoming = data.tables.app_settings?.find((r) => r.key === DELETED_NUMBERS_KEY);
  if (incoming && typeof incoming.json === "string") {
    try {
      const local = await readDeletedNumbers();
      const merged = mergeDeletedNumbers(local, JSON.parse(incoming.json)?.v);
      await db.runAsync(
        `INSERT OR REPLACE INTO app_settings (key, json) VALUES (?, ?)`,
        DELETED_NUMBERS_KEY,
        JSON.stringify({ v: merged })
      );
    } catch (err) {
      console.warn("silinen form numaraları birleştirilemedi", err);
    }
  }
  return documents;
}

export async function readDeletedNumbers(): Promise<string[]> {
  await ensureBackupTables();
  const row = (await getDatabase().getFirstAsync(`SELECT json FROM app_settings WHERE key = ?`, DELETED_NUMBERS_KEY)) as
    | { json?: string }
    | null;
  try {
    const v = row?.json ? JSON.parse(row.json)?.v : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
