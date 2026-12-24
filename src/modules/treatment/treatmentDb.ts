import { getDatabase } from "../../storage/database";
import { oncePerDatabase } from "../../storage/tables";
import { EMPTY_PROFILE } from "./defaultProfile";
import type { Biocide, FirmProfile, TreatmentForm } from "./treatment.types";

/**
 * İlaçlama formu verileri, uygulamanın mevcut SQLite veritabanında.
 * Her kayıt tam haliyle JSON olarak tutulur; arama/sıralama için gereken
 * birkaç alan ayrıca sütun olarak yazılır.
 */

export const SETTING_KEYS = {
  hedefZararlilar: "hedefZararlilar",
  oneriMetinleri: "oneriMetinleri",
  sonIlaclamaFiyati: "sonIlaclamaFiyati",
} as const;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS firm_profile (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS biocides (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updatedAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS treatment_forms (
     id TEXT PRIMARY KEY NOT NULL,
     json TEXT NOT NULL,
     status TEXT NOT NULL,
     formNo TEXT,
     buyerVknTckn TEXT,
     updatedAt TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS treatment_form_images (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL)`,
];

function db() {
  return getDatabase();
}

function parse<T>(row: { json?: string } | null | undefined): T | null {
  if (!row?.json) return null;
  try {
    return JSON.parse(row.json) as T;
  } catch {
    return null;
  }
}

export const initTreatmentTables = oncePerDatabase(async (database) => {
  for (const sql of TABLES) {
    await database.runAsync(sql);
  }
});

// ---- Firma profili ----

/** Kayıtlı firma bilgileri; hiç kaydedilmemişse boş alanlar. */
export async function getFirmProfile(): Promise<FirmProfile> {
  const saved = parse<FirmProfile>(await db().getFirstAsync(`SELECT json FROM firm_profile WHERE id = ?`, "main"));
  return saved ?? EMPTY_PROFILE;
}

export async function saveFirmProfile(profile: FirmProfile): Promise<void> {
  await db().runAsync(
    `INSERT OR REPLACE INTO firm_profile (id, json) VALUES (?, ?)`,
    "main",
    JSON.stringify(profile)
  );
}

// ---- İlaç kataloğu ----

export async function listBiocides(): Promise<Biocide[]> {
  const rows = (await db().getAllAsync(`SELECT json FROM biocides ORDER BY updatedAt DESC`)) as any[];
  return rows.map((row) => parse<Biocide>(row)).filter((b): b is Biocide => Boolean(b));
}

export async function saveBiocide(biocide: Biocide): Promise<void> {
  await db().runAsync(
    `INSERT OR REPLACE INTO biocides (id, json, updatedAt) VALUES (?, ?, ?)`,
    biocide.id,
    JSON.stringify(biocide),
    new Date().toISOString()
  );
}

export async function deleteBiocide(id: string): Promise<void> {
  await db().runAsync(`DELETE FROM biocides WHERE id = ?`, id);
}

// ---- Formlar ----

/**
 * İmzalar, logo ve kaşe (base64) ayrı tabloda tutulur; arşiv listesi ve numara
 * sorgusu yüzlerce formun görsellerini belleğe almaz.
 */
type FormImages = { musteriImzaPng?: string; logoPng?: string; stampPng?: string; ekipSorumlusuImzaPng?: string };

function splitImages(form: TreatmentForm): { light: TreatmentForm; images: FormImages } {
  const { musteriImzaPng, firmSnapshot, ...rest } = form;
  const images: FormImages = { musteriImzaPng };
  let light: TreatmentForm = rest;
  if (firmSnapshot) {
    const { logoPng, stampPng, ekipSorumlusuImzaPng, ...firm } = firmSnapshot;
    images.logoPng = logoPng;
    images.stampPng = stampPng;
    images.ekipSorumlusuImzaPng = ekipSorumlusuImzaPng;
    light = { ...rest, firmSnapshot: firm };
  }
  return { light, images };
}

function mergeImages(light: TreatmentForm, images: FormImages | null): TreatmentForm {
  if (!images) return light;
  const form: TreatmentForm = { ...light };
  if (images.musteriImzaPng !== undefined) form.musteriImzaPng = images.musteriImzaPng;
  if (form.firmSnapshot) {
    form.firmSnapshot = { ...form.firmSnapshot };
    if (images.logoPng !== undefined) form.firmSnapshot.logoPng = images.logoPng;
    if (images.stampPng !== undefined) form.firmSnapshot.stampPng = images.stampPng;
    if (images.ekipSorumlusuImzaPng !== undefined) form.firmSnapshot.ekipSorumlusuImzaPng = images.ekipSorumlusuImzaPng;
  }
  return form;
}

/** Görseller dahil formun tamamı (imza, PDF, düzenleme için). */
export async function getForm(id: string): Promise<TreatmentForm | null> {
  const light = parse<TreatmentForm>(await db().getFirstAsync(`SELECT json FROM treatment_forms WHERE id = ?`, id));
  if (!light) return null;
  const images = parse<FormImages>(await db().getFirstAsync(`SELECT json FROM treatment_form_images WHERE id = ?`, id));
  return mergeImages(light, images);
}

export async function saveForm(form: TreatmentForm): Promise<void> {
  const { light, images } = splitImages(form);
  await db().runAsync(
    `INSERT OR REPLACE INTO treatment_form_images (id, json) VALUES (?, ?)`,
    form.id,
    JSON.stringify(images)
  );
  await db().runAsync(
    `INSERT OR REPLACE INTO treatment_forms (id, json, status, formNo, buyerVknTckn, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`,
    form.id,
    JSON.stringify(light),
    form.status,
    form.formNo ?? null,
    form.buyerVknTckn,
    form.updatedAt
  );
}

/** Arşiv listesi için formlar — imza/kaşe görselleri olmadan. Tamamı için getForm. */
export async function listForms(): Promise<TreatmentForm[]> {
  const rows = (await db().getAllAsync(
    `SELECT json FROM treatment_forms ORDER BY updatedAt DESC`
  )) as any[];
  return rows.map((row) => parse<TreatmentForm>(row)).filter((f): f is TreatmentForm => Boolean(f));
}

const DELETED_NUMBERS_KEY = "silinenFormNolari";

/**
 * Dolu sayılan form numaraları. Silinen formların numaraları da dahil:
 * son form silinse bile aynı numara başka bir forma verilmez.
 */
export async function allFormNumbers(): Promise<string[]> {
  const rows = (await db().getAllAsync(
    `SELECT formNo FROM treatment_forms WHERE formNo IS NOT NULL`
  )) as Array<{ formNo?: string | null }>;
  const live = rows.map((r) => r.formNo).filter((n): n is string => Boolean(n));
  return [...live, ...(await getSetting<string[]>(DELETED_NUMBERS_KEY, []))];
}

/** Formu telefondan kalıcı olarak siler (kayıt + imza görselleri). PDF dosyasını çağıran siler. */
export async function deleteForm(id: string): Promise<void> {
  const light = parse<TreatmentForm>(await db().getFirstAsync(`SELECT json FROM treatment_forms WHERE id = ?`, id));
  if (light?.formNo) {
    const deleted = await getSetting<string[]>(DELETED_NUMBERS_KEY, []);
    if (!deleted.includes(light.formNo)) {
      await setSetting(DELETED_NUMBERS_KEY, [...deleted, light.formNo]);
    }
  }
  await db().runAsync(`DELETE FROM treatment_form_images WHERE id = ?`, id);
  await db().runAsync(`DELETE FROM treatment_forms WHERE id = ?`, id);
}

// ---- Ayarlar ----

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const value = parse<{ v: T }>(await db().getFirstAsync(`SELECT json FROM app_settings WHERE key = ?`, key));
  return value ? value.v : fallback;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await db().runAsync(
    `INSERT OR REPLACE INTO app_settings (key, json) VALUES (?, ?)`,
    key,
    JSON.stringify({ v: value })
  );
}
