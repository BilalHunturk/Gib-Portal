import { getDatabase, initDatabase } from "../../storage/database";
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

export async function initTreatmentTables(): Promise<void> {
  await initDatabase();
  for (const sql of TABLES) {
    await db().runAsync(sql);
  }
}

// ---- Firma profili ----

export async function getFirmProfile(): Promise<FirmProfile | null> {
  return parse<FirmProfile>(await db().getFirstAsync(`SELECT json FROM firm_profile WHERE id = ?`, "main"));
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

export async function getForm(id: string): Promise<TreatmentForm | null> {
  return parse<TreatmentForm>(await db().getFirstAsync(`SELECT json FROM treatment_forms WHERE id = ?`, id));
}

export async function saveForm(form: TreatmentForm): Promise<void> {
  await db().runAsync(
    `INSERT OR REPLACE INTO treatment_forms (id, json, status, formNo, buyerVknTckn, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`,
    form.id,
    JSON.stringify(form),
    form.status,
    form.formNo ?? null,
    form.buyerVknTckn,
    form.updatedAt
  );
}

export async function listForms(): Promise<TreatmentForm[]> {
  const rows = (await db().getAllAsync(
    `SELECT json FROM treatment_forms ORDER BY updatedAt DESC`
  )) as any[];
  return rows.map((row) => parse<TreatmentForm>(row)).filter((f): f is TreatmentForm => Boolean(f));
}

export async function allFormNumbers(): Promise<string[]> {
  return (await listForms()).map((f) => f.formNo).filter((n): n is string => Boolean(n));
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
