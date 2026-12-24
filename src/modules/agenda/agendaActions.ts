import type { AgendaFirm, Changes, FirmPrefs, Visit } from "./agenda.types";
import { monthOf, nextWorkDay } from "./calendar";

// Her işlem yazılacak yeni satırları üretir; yazma ve geri alma agendaDb'dedir.
// Elle dokunulan kayıt taslak olmaktan çıkar.

type Stamp = { id: string; now: string };

export function prefsOf(firm: Pick<AgendaFirm, "id" | "aylik" | "bekliyor">, patch: Partial<FirmPrefs>, now: string): FirmPrefs {
  return { id: firm.id, aylik: firm.aylik, bekliyor: firm.bekliyor, ...patch, updatedAt: now };
}

/** Güne kayıt yazar; firma bekleyenlerden çıkar. */
export function addVisit(
  target: AgendaFirm | string,
  at: { tarih: string; saat?: string; taslak?: boolean },
  { id, now }: Stamp
): Changes {
  const firm = typeof target === "string" ? null : target;
  const visit: Visit = {
    id,
    firmId: firm?.id ?? null,
    ad: firm?.ad ?? String(target),
    tarih: at.tarih,
    saat: at.saat ?? "",
    durum: "planlandi",
    taslak: at.taslak ?? false,
    not: "",
    createdAt: now,
    updatedAt: now,
  };
  return { visits: [visit], prefs: firm?.bekliyor ? [prefsOf(firm, { bekliyor: null }, now)] : [] };
}

export function editVisit(visit: Visit, patch: Partial<Pick<Visit, "tarih" | "saat" | "not" | "durum">>, now: string): Changes {
  return { visits: [{ ...visit, ...patch, taslak: false, updatedAt: now }] };
}

export const toggleDone = (visit: Visit, now: string) =>
  editVisit(visit, { durum: visit.durum === "yapildi" ? "planlandi" : "yapildi" }, now);

/** Geride kalmış kayıt da bugünden sonraki iş gününe gider. */
export const tomorrowOf = (visit: Visit, today: string, offDays: readonly number[]) =>
  nextWorkDay(visit.tarih > today ? visit.tarih : today, offDays);

export const removeVisit = (visit: Visit, now: string): Changes => ({ visits: [{ ...visit, silindi: now, updatedAt: now }] });

/** Kayıt kalkar, firma bekleyenlere geçer. */
export function sendToWaiting(visit: Visit, firm: AgendaFirm, now: string): Changes {
  return { ...removeVisit(visit, now), prefs: [prefsOf(firm, { bekliyor: now }, now)] };
}

export function confirmMonth(visits: Visit[], month: string, now: string): Changes {
  return {
    visits: visits
      .filter((v) => !v.silindi && v.taslak && monthOf(v.tarih) === month)
      .map((v) => ({ ...v, taslak: false, updatedAt: now })),
  };
}
