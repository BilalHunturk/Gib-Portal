import { getDatabase, initDatabase } from "../../storage/database";

/**
 * Bu telefondan gönderilen iptal talepleri. GİB listesi talepten sonra da
 * faturayı "Onaylandı" gösterebildiği için, aynı faturaya ikinci talep
 * gönderilmesin ve listede durum doğru görünsün diye yerelde tutulur.
 */

export type CancelRequestRecord = {
  ettn: string;
  belgeNo: string;
  aciklama: string;
  createdAt: string;
};

let ready: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await initDatabase();
      await getDatabase().runAsync(
        `CREATE TABLE IF NOT EXISTS cancel_requests (
           ettn TEXT PRIMARY KEY NOT NULL,
           belgeNo TEXT,
           aciklama TEXT,
           createdAt TEXT NOT NULL
         )`
      );
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export async function getCancelRequest(ettn: string): Promise<CancelRequestRecord | null> {
  await ensureTable();
  const row = (await getDatabase().getFirstAsync(
    `SELECT ettn, belgeNo, aciklama, createdAt FROM cancel_requests WHERE ettn = ?`,
    ettn
  )) as CancelRequestRecord | null;
  return row ?? null;
}

export async function listCancelRequestEttns(): Promise<Set<string>> {
  await ensureTable();
  const rows = (await getDatabase().getAllAsync(`SELECT ettn FROM cancel_requests`)) as Array<{
    ettn: string;
  }>;
  return new Set(rows.map((row) => row.ettn));
}

export async function recordCancelRequest(record: CancelRequestRecord): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync(
    `INSERT OR REPLACE INTO cancel_requests (ettn, belgeNo, aciklama, createdAt) VALUES (?, ?, ?, ?)`,
    record.ettn,
    record.belgeNo,
    record.aciklama,
    record.createdAt
  );
}
