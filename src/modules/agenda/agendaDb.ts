import * as Crypto from "expo-crypto";

import { getDatabase } from "../../storage/database";
import { oncePerDatabase } from "../../storage/tables";
import { inWriteQueue } from "../../storage/writeQueue";
import { absorbManualFirm, currentFirmId, initFirmTables, listFirmAliases, listFirms, manualFirmMatches } from "../firms/firmDb";
import type { TreatmentForm } from "../treatment/treatment.types";
import { getSetting, initTreatmentTables, listForms, setSetting } from "../treatment/treatmentDb";
import type { AgendaFirm, Changes, FirmPrefs, Visit } from "./agenda.types";
import { addVisit, editVisit, prefsOf } from "./agendaActions";
import { formFirmFinder, lastVisits, planMonth, toAgendaFirms, visitForForm } from "./agendaRules";

/** Ajanda kayıtları. Her kayıt JSON olarak tutulur; yedekte yenisi kalır (id, json, updatedAt). */

const OFF_DAYS_KEY = "ajandaKapaliGunler";
const DEFAULT_OFF_DAYS = [6];

export const initAgendaTables = oncePerDatabase(async (db) => {
  await initTreatmentTables();
  await initFirmTables();
  for (const table of ["agenda_visits", "agenda_firms"]) {
    await db.runAsync(`CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updatedAt TEXT NOT NULL)`);
  }
});

type Table = "agenda_visits" | "agenda_firms";
type Row = { id: string; updatedAt: string };

function parse<T>(rows: { json?: string }[]): T[] {
  return rows.flatMap((row) => {
    try {
      return row.json ? [JSON.parse(row.json) as T] : [];
    } catch {
      return [];
    }
  });
}

const readAll = async <T>(table: Table) => parse<T>(await getDatabase().getAllAsync(`SELECT json FROM ${table}`));
const readOne = async <T>(table: Table, id: string) =>
  parse<T>(await getDatabase().getAllAsync(`SELECT json FROM ${table} WHERE id = ?`, id))[0] ?? null;

async function write(table: Table, row: Row): Promise<void> {
  await getDatabase().runAsync(
    `INSERT OR REPLACE INTO ${table} (id, json, updatedAt) VALUES (?, ?, ?)`,
    row.id,
    JSON.stringify(row),
    row.updatedAt
  );
}

const now = () => new Date().toISOString();

export type Undo = () => Promise<void>;

/** Değişen alanları kaydın o anki halinin üstüne yazar. Yazma sırasının içinde çağrılır. */
async function apply({ visits = [], prefs = [] }: Changes): Promise<Undo> {
  const oldVisits: Visit[] = [];
  const oldPrefs: FirmPrefs[] = [];
  for (const patch of visits) {
    const old = await readOne<Visit>("agenda_visits", patch.id);
    if (!old && !patch.tarih) continue;
    const row = await onCurrentFirm({ ...old, ...patch } as Visit);
    oldVisits.push(old ?? { ...row, silindi: row.updatedAt, geriAlindi: true });
    await write("agenda_visits", row);
  }
  for (const patch of prefs) {
    const id = await currentFirmId(patch.id);
    const old = (await readOne<FirmPrefs>("agenda_firms", id)) ?? { id, aylik: true, bekliyor: null, updatedAt: patch.updatedAt };
    oldPrefs.push(old);
    await write("agenda_firms", { ...old, ...patch, id });
  }
  return () =>
    inWriteQueue(async () => {
      // Geri alınan hal de yeni bir değişikliktir; yedekte eskisi onu ezmesin.
      for (const row of oldVisits) await write("agenda_visits", { ...(await onCurrentFirm(row)), updatedAt: now() });
      for (const row of oldPrefs) await write("agenda_firms", { ...row, id: await currentFirmId(row.id), updatedAt: now() });
    });
}

/** Elle eklenen firma bu arada faturalı firmayla birleştiyse kayıt ona bağlanır. */
const onCurrentFirm = async (visit: Visit): Promise<Visit> => ({
  ...visit,
  firmId: visit.firmId && (await currentFirmId(visit.firmId)),
});

/** Değişiklikleri yazar; dönen işlev önceki hale getirir. */
export async function commit(changes: Changes): Promise<Undo> {
  await initAgendaTables();
  return inWriteQueue(() => apply(changes));
}

export type Agenda = {
  /** Silinmemiş ziyaretler. */
  visits: Visit[];
  /** Kullanıcının sildikleri; ay hazırlanırken yeniden yazılmaz. */
  deleted: Visit[];
  firms: AgendaFirm[];
  offDays: number[];
};

export async function getOffDays(): Promise<number[]> {
  await initTreatmentTables();
  return getSetting<number[]>(OFF_DAYS_KEY, DEFAULT_OFF_DAYS);
}
export const saveOffDays = (days: number[]) => setSetting(OFF_DAYS_KEY, days);

async function read(): Promise<Agenda & { firmOfForm: (form: TreatmentForm) => string | null }> {
  const [all, prefs, records, aliases, forms, offDays] = await Promise.all([
    readAll<Visit>("agenda_visits"),
    readAll<FirmPrefs>("agenda_firms"),
    listFirms(),
    listFirmAliases(),
    listForms(),
    getOffDays(),
  ]);
  const visits = all.filter((v) => !v.silindi);
  const deleted = all.filter((v) => v.silindi);
  const infos = records.map((r) => r.firm);
  const firmOfForm = formFirmFinder(infos, aliases);
  const last = lastVisits({ firms: infos, visits, forms, firmOfForm });
  return { visits, deleted, firms: toAgendaFirms(records, new Map(prefs.map((p) => [p.id, p])), last), offDays, firmOfForm };
}

export async function loadAgenda(): Promise<Agenda> {
  await initAgendaTables();
  await mergeManualFirms();
  return read();
}

/** Yalnız ziyaretler; ana sayfa için. */
export async function loadVisits(): Promise<Visit[]> {
  await initAgendaTables();
  return (await readAll<Visit>("agenda_visits")).filter((v) => !v.silindi);
}

/** Ayın taslaklarını yazar. Sıra içinde yeniden hesaplandığı için iki kez basılınca kopya oluşmaz. */
export async function prepareMonth(month: string): Promise<{ count: number; firstDay: string | null; undo: Undo }> {
  await initAgendaTables();
  return inWriteQueue(async () => {
    const agenda = await read();
    const planned = planMonth({ month, ...agenda });
    const at = now();
    const changes = planned.map(({ firm, tarih }) => addVisit(firm, { tarih, taslak: true }, { id: Crypto.randomUUID(), now: at }));
    const undo = await apply({
      visits: changes.flatMap((c) => c.visits ?? []),
      prefs: changes.flatMap((c) => c.prefs ?? []),
    });
    const firstDay = planned.map((p) => p.tarih).sort()[0] ?? null;
    return { count: planned.length, firstDay, undo };
  });
}

/** Ek-1 imzalanınca ziyaret formun gününde "yapıldı" olur ve firma bekleyenlerden çıkar. */
export async function markFormSigned(form: TreatmentForm): Promise<void> {
  await initAgendaTables();
  await inWriteQueue(async () => {
    const agenda = await read();
    const at = now();
    const firmId = agenda.firmOfForm(form);
    const visit = visitForForm(form, firmId, agenda.visits);
    const firm = agenda.firms.find((f) => f.id === (visit?.firmId ?? firmId));
    // Planlanan günden önce ya da sonra gidildiyse kart gerçekten gidilen güne geçer.
    const onDay = visit && visit.tarih >= form.tarih && visit.tarih <= (form.bitisTarihi || form.tarih);
    await apply({
      visits: visit ? editVisit(visit, { durum: "yapildi", tarih: onDay ? visit.tarih : form.tarih }, at).visits : [],
      prefs: firm?.bekliyor ? [prefsOf(firm, { bekliyor: null }, at)] : [],
    });
  });
}

/** Elle eklenen firma aynı adla faturadan gelince ziyaretleri ve ayarı ona geçer. */
export async function mergeManualFirms(): Promise<void> {
  await initAgendaTables();
  if (!(await manualFirmMatches()).length) return;
  await inWriteQueue(async () => {
    // Beklerken başkası birleştirmiş olabilir; eşleşmeye sırada yeniden bakılır.
    for (const [from, to] of await manualFirmMatches()) {
      const at = now();
      const visits = (await readAll<Visit>("agenda_visits")).filter((v) => v.firmId === from);
      const [mine, theirs] = [await readOne<FirmPrefs>("agenda_firms", from), await readOne<FirmPrefs>("agenda_firms", to)];
      await apply({
        visits: visits.map((v) => ({ id: v.id, firmId: to, updatedAt: at })),
        prefs: mine && !theirs ? [{ ...mine, id: to, updatedAt: at }] : [],
      });
      await absorbManualFirm(from, to);
    }
  });
}
