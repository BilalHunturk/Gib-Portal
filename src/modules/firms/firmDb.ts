import { getDatabase, initDatabase } from "../../storage/database";
import { inWriteQueue } from "../../storage/writeQueue";
import type { SavedBuyer } from "../buyers/buyer.types";
import type { Firm, FirmAddress, FirmField, FirmInvoice, FirmRecord, ScanWeek } from "./firm.types";
import { fold } from "./firmRules";

/** Elle eklenen firmanın kimliği böyle başlar; faturası olmasa da listede görünür. */
const MANUAL_PREFIX = "el:";
const LISTED = `(faturaSayisi > 0 OR id LIKE '${MANUAL_PREFIX}%' OR id IN (SELECT toId FROM firm_merges))`;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS firms (
     id TEXT PRIMARY KEY NOT NULL,
     vknTckn TEXT NOT NULL,
     ad TEXT NOT NULL,
     tur TEXT NOT NULL,
     aliciAdi TEXT NOT NULL DEFAULT '',
     aliciSoyadi TEXT NOT NULL DEFAULT '',
     vergiDairesi TEXT NOT NULL DEFAULT '',
     telefon TEXT NOT NULL DEFAULT '',
     eposta TEXT NOT NULL DEFAULT '',
     ilkFatura TEXT NOT NULL,
     sonFatura TEXT NOT NULL,
     faturaSayisi INTEGER NOT NULL,
     sonFaturaJson TEXT,
     elleAlanlar TEXT NOT NULL DEFAULT '[]',
     ayrintiDurumu TEXT NOT NULL DEFAULT 'bekliyor',
     ayrintiEttn TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS firm_addresses (
     id TEXT PRIMARY KEY NOT NULL,
     firmId TEXT NOT NULL,
     adres TEXT NOT NULL,
     ilce TEXT NOT NULL,
     sehir TEXT NOT NULL,
     kaynak TEXT NOT NULL,
     ana INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS firm_invoices (
     ettn TEXT PRIMARY KEY NOT NULL,
     belgeNo TEXT NOT NULL,
     firmId TEXT NOT NULL,
     ad TEXT NOT NULL,
     vknTckn TEXT NOT NULL,
     tarih TEXT NOT NULL,
     tutar TEXT NOT NULL,
     sayilir INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS firm_invoices_firm ON firm_invoices (firmId, tarih)`,
  `CREATE TABLE IF NOT EXISTS firm_scan_weeks (start TEXT PRIMARY KEY NOT NULL)`,
  // Elle eklenmiş firmanın hangi faturalı firmaya geçtiği; eski kimlik bir yerde kaldıysa yenisi bulunur.
  `CREATE TABLE IF NOT EXISTS firm_merges (fromId TEXT PRIMARY KEY NOT NULL, toId TEXT NOT NULL)`,
];

/** Tabloları hazırlanmış veritabanları; aramada her tuşta yeniden denenmesin. */
const ready = new WeakSet<object>();

export async function initFirmTables(): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  if (ready.has(db)) return;
  for (const sql of TABLES) {
    await db.runAsync(sql);
  }
  ready.add(db);
}

// ---- Satır çevirme ----

type FirmRow = Omit<Firm, "elleAlanlar"> & { elleAlanlar: string };
type AddressRow = Omit<FirmAddress, "ana"> & { ana: number };
type InvoiceRow = Omit<FirmInvoice, "sayilir"> & { sayilir: number };

const FIRM_FIELDS: FirmField[] = ["ad", "telefon", "eposta"];

function manualFields(json: string): FirmField[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const toFirm = (row: FirmRow): Firm => ({ ...row, elleAlanlar: manualFields(row.elleAlanlar) });
const toAddress = (row: AddressRow): FirmAddress => ({ ...row, ana: Boolean(row.ana) });

/** Elle eklenmişken faturalı firmaya geçen kaydın bugünkü kimliği; diğerlerinde aynısı. */
export async function currentFirmId(id: string): Promise<string> {
  if (!id.startsWith(MANUAL_PREFIX)) return id;
  const row = (await getDatabase().getFirstAsync(`SELECT toId FROM firm_merges WHERE fromId = ?`, id)) as { toId: string } | null;
  return row?.toId ?? id;
}

// ---- Tarama ----

/** Firmanın sayı, tarih ve adını sayılan faturalarından yeniden hesaplar. */
async function refreshFirm(db: any, firmId: string): Promise<void> {
  const invoices = (await db.getAllAsync(
    `SELECT * FROM firm_invoices WHERE firmId = ? AND sayilir = 1 ORDER BY tarih DESC, belgeNo DESC`,
    firmId
  )) as InvoiceRow[];
  const current = (await db.getFirstAsync(`SELECT * FROM firms WHERE id = ?`, firmId)) as FirmRow | null;

  if (invoices.length === 0) {
    // Elle girilen bilgiler kaybolmasın diye kayıt durur; baştan elle eklenmediyse listede görünmez.
    if (current) {
      await db.runAsync(
        `UPDATE firms SET faturaSayisi = 0, ilkFatura = '', sonFatura = '', ayrintiDurumu = 'tamam', ayrintiEttn = NULL WHERE id = ?`,
        firmId
      );
    }
    return;
  }

  const newest = invoices[0];
  const oldest = invoices[invoices.length - 1];
  if (!current) {
    await db.runAsync(
      `INSERT INTO firms (id, vknTckn, ad, tur, ilkFatura, sonFatura, faturaSayisi) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      firmId,
      newest.vknTckn,
      newest.ad,
      newest.vknTckn.length === 10 ? "corporate" : "person",
      oldest.tarih,
      newest.tarih,
      invoices.length
    );
    return;
  }

  const ad = manualFields(current.elleAlanlar).includes("ad") ? current.ad : newest.ad;
  const detail = current.ayrintiEttn === newest.ettn ? current.ayrintiDurumu : "bekliyor";
  await db.runAsync(
    `UPDATE firms SET ad = ?, ilkFatura = ?, sonFatura = ?, faturaSayisi = ?, ayrintiDurumu = ? WHERE id = ?`,
    ad,
    oldest.tarih,
    newest.tarih,
    invoices.length,
    detail,
    firmId
  );
}

/**
 * Bir haftanın faturalarını ve firmalarını, en son da "tarandı" bilgisini yazar.
 * Yarıda kesilirse hafta yeniden taranır; aynı fatura iki kez sayılmaz.
 * `complete` false ise (içinde bulunulan hafta) hafta yine taranır.
 */
export async function saveWeek(week: ScanWeek, invoices: FirmInvoice[], complete: boolean): Promise<void> {
  await inWriteQueue(async () => {
    const db = getDatabase();
    const touched = new Set<string>();
    for (const i of invoices) {
      await db.runAsync(
        `INSERT OR REPLACE INTO firm_invoices (ettn, belgeNo, firmId, ad, vknTckn, tarih, tutar, sayilir)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        i.ettn,
        i.belgeNo,
        i.firmId,
        i.ad,
        i.vknTckn,
        i.tarih,
        i.tutar,
        i.sayilir ? 1 : 0
      );
      touched.add(i.firmId);
    }
    for (const firmId of touched) {
      await refreshFirm(db, firmId);
    }
    if (complete) {
      await db.runAsync(`INSERT OR REPLACE INTO firm_scan_weeks (start) VALUES (?)`, week.start);
    }
  });
}

export async function finishedWeeks(): Promise<Set<string>> {
  const rows = (await getDatabase().getAllAsync(`SELECT start FROM firm_scan_weeks`)) as Array<{ start: string }>;
  return new Set(rows.map((r) => r.start));
}

// ---- Ayrıntı (adres, son fatura kalemleri) ----

/** Adresi istenecek firmalar ve en yeni faturaları; yeni faturalı firma önce. */
export async function firmsWithoutDetail(): Promise<{ firmId: string; ettn: string }[]> {
  const rows = (await getDatabase().getAllAsync(
    `SELECT f.id AS firmId,
            (SELECT i.ettn FROM firm_invoices i WHERE i.firmId = f.id AND i.sayilir = 1
              ORDER BY i.tarih DESC, i.belgeNo DESC LIMIT 1) AS ettn
       FROM firms f
      WHERE f.ayrintiDurumu = 'bekliyor' AND f.faturaSayisi > 0
      ORDER BY f.sonFatura DESC, f.id`
  )) as Array<{ firmId: string; ettn: string | null }>;
  // Yedekten gelen firmanın faturası henüz taranmamış olabilir.
  return rows.filter((r): r is { firmId: string; ettn: string } => Boolean(r.ettn));
}

export async function saveDetail(firmId: string, ettn: string, buyer: SavedBuyer): Promise<void> {
  await inWriteQueue(async () => {
    const db = getDatabase();
    const row = (await db.getFirstAsync(`SELECT * FROM firms WHERE id = ?`, firmId)) as FirmRow | null;
    if (!row) return;
    const manual = manualFields(row.elleAlanlar);
    const keep = (field: FirmField, incoming?: string) =>
      manual.includes(field) ? row[field] : incoming?.trim() || row[field];

    const adres = (buyer.adres ?? "").trim();
    const ilce = (buyer.mahalleSemtIlce ?? "").trim();
    const sehir = (buyer.sehir ?? "").trim();
    if (adres || ilce) {
      // Kimlik adresin kendisinden gelir: elle düzeltilen adresin eski hali geri eklenmez.
      const id = `${firmId}#${fold([adres, ilce, sehir].join(" ")).replace(/[^a-z0-9]+/g, " ").trim()}`;
      await db.runAsync(
        `INSERT OR IGNORE INTO firm_addresses (id, firmId, adres, ilce, sehir, kaynak, ana) VALUES (?, ?, ?, ?, ?, 'fatura', 0)`,
        id,
        firmId,
        adres,
        ilce,
        sehir
      );
      await db.runAsync(`UPDATE firm_addresses SET ana = (id = ?) WHERE firmId = ?`, id, firmId);
    }

    // En son: yarıda kesilirse ayrıntı yeniden istenir.
    await db.runAsync(
      `UPDATE firms SET tur = ?, aliciAdi = ?, aliciSoyadi = ?, vergiDairesi = ?, telefon = ?, eposta = ?,
              sonFaturaJson = ?, ayrintiDurumu = 'tamam', ayrintiEttn = ? WHERE id = ?`,
      buyer.type,
      buyer.aliciAdi ?? "",
      buyer.aliciSoyadi ?? "",
      buyer.vergiDairesi?.trim() || row.vergiDairesi,
      keep("telefon", buyer.tel),
      keep("eposta", buyer.eposta),
      buyer.lastInvoiceJson ?? row.sonFaturaJson,
      ettn,
      firmId
    );
  });
}

export async function markDetailFailed(firmId: string, ettn: string): Promise<void> {
  await getDatabase().runAsync(
    `UPDATE firms SET ayrintiDurumu = 'alinamadi', ayrintiEttn = ? WHERE id = ?`,
    ettn,
    firmId
  );
}

/** Alınamayan adresleri yeniden sıraya koyar (tek firma ya da hepsi). */
export async function retryDetails(firmId?: string): Promise<void> {
  const sql = `UPDATE firms SET ayrintiDurumu = 'bekliyor' WHERE ayrintiDurumu = 'alinamadi'`;
  if (firmId) await getDatabase().runAsync(`${sql} AND id = ?`, firmId);
  else await getDatabase().runAsync(sql);
}

// ---- Okuma ve elle düzenleme ----

const ADDRESS_ORDER = `ORDER BY ana DESC, rowid`;

let listed: FirmRecord[] = [];

/** Son okunan listedeki hali; firma sayfası asıl okuma bitene kadar boş durmasın diye. */
export const listedFirm = (firmId: string): FirmRecord | null => listed.find((r) => r.firm.id === firmId) ?? null;

export async function listFirms(): Promise<FirmRecord[]> {
  const db = getDatabase();
  const firms = (await db.getAllAsync(
    `SELECT * FROM firms WHERE ${LISTED} ORDER BY sonFatura DESC, ad`
  )) as FirmRow[];
  const addresses = (await db.getAllAsync(`SELECT * FROM firm_addresses ${ADDRESS_ORDER}`)) as AddressRow[];
  const byFirm = new Map<string, FirmAddress[]>();
  for (const row of addresses) {
    const list = byFirm.get(row.firmId);
    if (list) list.push(toAddress(row));
    else byFirm.set(row.firmId, [toAddress(row)]);
  }
  listed = firms.map((row) => ({ firm: toFirm(row), addresses: byFirm.get(row.id) ?? [] }));
  return listed;
}

/** Arama için yalnız ad ve numaralar; adres ve fatura kalemleri okunmaz. */
export async function listFirmNames(): Promise<Firm[]> {
  const rows = (await getDatabase().getAllAsync(
    `SELECT id, vknTckn, ad, tur, aliciAdi, aliciSoyadi, elleAlanlar FROM firms
      WHERE ${LISTED} ORDER BY sonFatura DESC, ad`
  )) as FirmRow[];
  return rows.map(toFirm);
}

/** Verilen firmalar, istenen sırayla. */
export async function firmsByIds(ids: string[]): Promise<FirmRecord[]> {
  if (ids.length === 0) return [];
  const db = getDatabase();
  const marks = ids.map(() => "?").join(", ");
  const firms = (await db.getAllAsync(`SELECT * FROM firms WHERE id IN (${marks})`, ...ids)) as FirmRow[];
  const addresses = (await db.getAllAsync(
    `SELECT * FROM firm_addresses WHERE firmId IN (${marks}) ${ADDRESS_ORDER}`,
    ...ids
  )) as AddressRow[];
  return ids
    .map((id) => firms.find((row) => row.id === id))
    .filter((row): row is FirmRow => Boolean(row))
    .map((row) => ({ firm: toFirm(row), addresses: addresses.filter((a) => a.firmId === row.id).map(toAddress) }));
}

export async function getFirm(firmId: string): Promise<(FirmRecord & { invoices: FirmInvoice[] }) | null> {
  const db = getDatabase();
  const id = await currentFirmId(firmId);
  const row = (await db.getFirstAsync(`SELECT * FROM firms WHERE id = ?`, id)) as FirmRow | null;
  if (!row) return null;
  const addresses = (await db.getAllAsync(
    `SELECT * FROM firm_addresses WHERE firmId = ? ${ADDRESS_ORDER}`,
    id
  )) as AddressRow[];
  const invoices = (await db.getAllAsync(
    `SELECT * FROM firm_invoices WHERE firmId = ? AND sayilir = 1 ORDER BY tarih DESC, belgeNo DESC`,
    id
  )) as InvoiceRow[];
  return {
    firm: toFirm(row),
    addresses: addresses.map(toAddress),
    invoices: invoices.map((i) => ({ ...i, sayilir: true })),
  };
}

/** Elle yazılan alanlar işaretlenir; sonraki taramalar onları değiştirmez. */
export async function updateFirm(firmId: string, changes: Partial<Pick<Firm, FirmField>>): Promise<void> {
  await inWriteQueue(async () => {
    const db = getDatabase();
    const id = await currentFirmId(firmId);
    const row = (await db.getFirstAsync(`SELECT * FROM firms WHERE id = ?`, id)) as FirmRow | null;
    if (!row) throw new Error("Firma kaydı bulunamadı.");
    const next = { ad: row.ad, telefon: row.telefon, eposta: row.eposta, ...changes };
    const manual = new Set([...manualFields(row.elleAlanlar), ...(Object.keys(changes) as FirmField[])]);
    await db.runAsync(
      `UPDATE firms SET ad = ?, telefon = ?, eposta = ?, elleAlanlar = ? WHERE id = ?`,
      next.ad,
      next.telefon,
      next.eposta,
      JSON.stringify([...manual].sort()),
      id
    );
  });
}

export async function saveAddress(address: FirmAddress): Promise<void> {
  await inWriteQueue(async () => {
    await getDatabase().runAsync(
      `INSERT INTO firm_addresses (id, firmId, adres, ilce, sehir, kaynak, ana) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET adres = excluded.adres, ilce = excluded.ilce, sehir = excluded.sehir, kaynak = excluded.kaynak`,
      address.id,
      await currentFirmId(address.firmId),
      address.adres,
      address.ilce,
      address.sehir,
      address.kaynak,
      address.ana ? 1 : 0
    );
  });
}

/**
 * Yedekteki elle yazılanları, telefonda zaten olan ve henüz elle değiştirilmemiş
 * kayıtlara taşır (yeni telefonda önce aktarım yapılıp sonra Drive bağlanınca).
 */
export async function mergeManualEdits(
  firms: Record<string, unknown>[] = [],
  addresses: Record<string, unknown>[] = []
): Promise<void> {
  await inWriteQueue(async () => {
    const db = getDatabase();
    for (const row of firms) {
      const fields = manualFields(String(row.elleAlanlar ?? "")).filter((f) => FIRM_FIELDS.includes(f));
      if (fields.length === 0) continue;
      await db.runAsync(
        `UPDATE firms SET ${fields.map((f) => `${f} = ?`).join(", ")}, elleAlanlar = ? WHERE id = ? AND elleAlanlar = '[]'`,
        ...fields.map((f) => String(row[f] ?? "")),
        JSON.stringify(fields),
        String(row.id)
      );
    }
    for (const row of addresses) {
      if (row.kaynak !== "elle") continue;
      await db.runAsync(
        `UPDATE firm_addresses SET adres = ?, ilce = ?, sehir = ?, kaynak = 'elle' WHERE id = ? AND kaynak = 'fatura'`,
        String(row.adres ?? ""),
        String(row.ilce ?? ""),
        String(row.sehir ?? ""),
        String(row.id)
      );
    }
  });
}

/** Faturalarda geçen adlar; firmanın adı sonradan değişmiş olabilir. */
export async function listFirmAliases(): Promise<{ firmId: string; ad: string }[]> {
  return (await getDatabase().getAllAsync(`SELECT DISTINCT firmId, ad FROM firm_invoices`)) as { firmId: string; ad: string }[];
}

// ---- Elle eklenen firma ----

export type ManualFirm = { ad: string; telefon?: string; adres?: string; ilce?: string; sehir?: string };

/** Faturası olmayan firma ekler; aynı adda firma varsa onu döner. */
export async function addManualFirm(input: ManualFirm, newId: string): Promise<{ id: string; existed: boolean }> {
  const ad = input.ad.replace(/\s+/g, " ").trim();
  const same = (await listFirmNames()).find((f) => fold(f.ad) === fold(ad));
  if (same) return { id: same.id, existed: true };
  const id = `${MANUAL_PREFIX}${newId}`;
  await inWriteQueue(async () => {
    const db = getDatabase();
    await db.runAsync(
      `INSERT INTO firms (id, vknTckn, ad, tur, telefon, ilkFatura, sonFatura, faturaSayisi, elleAlanlar, ayrintiDurumu)
       VALUES (?, '', ?, 'corporate', ?, '', '', 0, '["ad","telefon"]', 'tamam')`,
      id,
      ad,
      input.telefon?.trim() ?? ""
    );
    const [adres, ilce, sehir] = [input.adres, input.ilce, input.sehir].map((v) => v?.trim() ?? "");
    if (adres || ilce) {
      await db.runAsync(
        `INSERT INTO firm_addresses (id, firmId, adres, ilce, sehir, kaynak, ana) VALUES (?, ?, ?, ?, ?, 'elle', 1)`,
        `${id}#1`,
        id,
        adres,
        ilce,
        sehir
      );
    }
  });
  return { id, existed: false };
}

export async function deleteManualFirm(id: string): Promise<void> {
  if (!id.startsWith(MANUAL_PREFIX)) return;
  await inWriteQueue(async () => {
    await getDatabase().runAsync(`DELETE FROM firm_addresses WHERE firmId = ?`, id);
    await getDatabase().runAsync(`DELETE FROM firms WHERE id = ?`, id);
  });
}

/**
 * Elle eklenmiş firmalardan sonradan aynı adla faturası gelenler: [elle, faturalı].
 * Aynı adda birden çok faturalı firma varsa hangisi olduğu bilinmez, dokunulmaz.
 */
export async function manualFirmMatches(): Promise<[string, string][]> {
  const firms = await listFirmNames();
  const manual = firms.filter((f) => f.id.startsWith(MANUAL_PREFIX));
  if (!manual.length) return [];
  const real = firms.filter((f) => !f.id.startsWith(MANUAL_PREFIX));
  return manual.flatMap((m): [string, string][] => {
    const same = real.filter((f) => fold(f.ad) === fold(m.ad));
    return same.length === 1 ? [[m.id, same[0].id]] : [];
  });
}

/**
 * Elle yazılan adres, telefon ve e-postayı faturalı firmaya taşır, elle eklenen
 * kaydı kaldırır. Yazma sırasının içinde çağrılır.
 */
export async function absorbManualFirm(manualId: string, firmId: string): Promise<void> {
  const db = getDatabase();
  const [from, to] = [
    (await db.getFirstAsync(`SELECT * FROM firms WHERE id = ?`, manualId)) as FirmRow | null,
    (await db.getFirstAsync(`SELECT * FROM firms WHERE id = ?`, firmId)) as FirmRow | null,
  ];
  if (!from || !to) return;
  const has = await db.getFirstAsync(`SELECT 1 AS n FROM firm_addresses WHERE firmId = ? AND ana = 1`, firmId);
  await db.runAsync(`UPDATE firm_addresses SET firmId = ?, ana = CASE WHEN ? THEN 0 ELSE ana END WHERE firmId = ?`, firmId, has ? 1 : 0, manualId);

  // Elle yazılan, faturadan gelenin yerine geçer ve sonraki faturalarda da korunur.
  const manual = new Set(manualFields(to.elleAlanlar));
  const next = { telefon: to.telefon, eposta: to.eposta };
  for (const field of ["telefon", "eposta"] as const) {
    if (!from[field] || manual.has(field)) continue;
    next[field] = from[field];
    manual.add(field);
  }
  await db.runAsync(
    `UPDATE firms SET telefon = ?, eposta = ?, elleAlanlar = ? WHERE id = ?`,
    next.telefon,
    next.eposta,
    JSON.stringify([...manual].sort()),
    firmId
  );
  await db.runAsync(`INSERT OR REPLACE INTO firm_merges (fromId, toId) VALUES (?, ?)`, manualId, firmId);
  await db.runAsync(`DELETE FROM firms WHERE id = ?`, manualId);
}
