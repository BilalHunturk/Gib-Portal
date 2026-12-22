import { getDatabase } from "../../storage/database";
import { oncePerDatabase } from "../../storage/tables";
import { nextFormNumber } from "../treatment/formNumber";
import { getSetting, initTreatmentTables, setSetting } from "../treatment/treatmentDb";
import type { Offer, OfferText } from "./offer.types";
import { DEFAULT_OFFER_TEXT } from "./offerRules";

/** Teklifler; her teklif tam haliyle JSON olarak tutulur. */

const NO_PREFIX = "TK-";
const TEXT_KEY = "teklifMetni";

export const initOfferTables = oncePerDatabase(async (db) => {
  await initTreatmentTables(); // Sabit metin ortak ayarlar tablosunda.
  await db.runAsync(
    `CREATE TABLE IF NOT EXISTS offers (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updatedAt TEXT NOT NULL)`
  );
  await db.runAsync(`CREATE TABLE IF NOT EXISTS offer_numbers (no TEXT PRIMARY KEY NOT NULL)`);
});

/** Yılın sıradaki teklif numarası; teklif silinse de yeniden kullanılmaz. */
export async function reserveOfferNo(year: number): Promise<string> {
  const rows = (await getDatabase().getAllAsync(`SELECT no FROM offer_numbers`)) as Array<{ no: string }>;
  const no = `${NO_PREFIX}${nextFormNumber(year, rows.map((r) => r.no.slice(NO_PREFIX.length)))}`;
  await getDatabase().runAsync(`INSERT INTO offer_numbers (no) VALUES (?)`, no);
  return no;
}

function parse(row: { json?: string } | null | undefined): Offer | null {
  try {
    return row?.json ? (JSON.parse(row.json) as Offer) : null;
  } catch {
    return null;
  }
}

export async function listOffers(): Promise<Offer[]> {
  const rows = (await getDatabase().getAllAsync(`SELECT json FROM offers ORDER BY updatedAt DESC`)) as Array<{ json?: string }>;
  return rows.map(parse).filter((o): o is Offer => Boolean(o));
}

export async function getOffer(id: string): Promise<Offer | null> {
  await saveQueue;
  return parse(await getDatabase().getFirstAsync(`SELECT json FROM offers WHERE id = ?`, id));
}

let saveQueue: Promise<unknown> = Promise.resolve();

/** Kayıtlar sırayla yazılır; hızlı yazarken eski hali yenisini ezmez. */
export function saveOffer(offer: Offer): Promise<void> {
  const job = () =>
    getDatabase().runAsync(
      `INSERT OR REPLACE INTO offers (id, json, updatedAt) VALUES (?, ?, ?)`,
      offer.id,
      JSON.stringify(offer),
      offer.updatedAt
    );
  const result = saveQueue.then(job, job);
  saveQueue = result.catch(() => undefined);
  return result.then(() => undefined);
}

export async function deleteOffer(id: string): Promise<void> {
  await saveQueue;
  await getDatabase().runAsync(`DELETE FROM offers WHERE id = ?`, id);
}

export const getOfferText = () => getSetting<OfferText>(TEXT_KEY, DEFAULT_OFFER_TEXT);
export const saveOfferText = (text: OfferText) => setSetting(TEXT_KEY, text);
