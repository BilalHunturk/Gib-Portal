import type { Firm, FirmRecord } from "../firms/firm.types";
import { firmIdOf, fold } from "../firms/firmRules";
import type { Siklik } from "../plan/plan.types";
import type { TreatmentForm } from "../treatment/treatment.types";
import type { AgendaFirm, FirmPrefs, MonthAction, Visit, WaitingItem } from "./agenda.types";
import { addDays, addMonths, daysInMonth, monthOf, nearestWorkDay, sameDayInMonth, weekOf } from "./calendar";

/** Sırası bu kadar aydan çok geçmiş firma kendiliğinden bekleyenlere düşmez; bırakılmış müşteriler listeyi doldurmasın. */
const OVERDUE_MONTHS = 2;
/** İki gidiş arası; ay ya da gün olarak. */
const STEPS: Record<Siklik, { ay: number } | { gun: number }> = {
  haftalik: { gun: 7 },
  "15gun": { gun: 15 },
  aylik: { ay: 1 },
  "2ay": { ay: 2 },
  "3ay": { ay: 3 },
};
/** Yapılmadan geçen ziyaret bu kadar gün hatırlatılır. */
const LEFTOVER_DAYS = 30;
/** "Ayı hazırla" ayın son günlerinde görünür. */
const PREPARE_DAYS = 7;

type FormInfo = Pick<TreatmentForm, "buyerVknTckn" | "musteriAdi" | "tarih" | "bitisTarihi" | "status">;

export const isManualFirm = (firmId: string) => firmId.startsWith("el:");
const alive = (v: Visit) => !v.silindi;
const isDay = (value: string | undefined): value is string => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "");
const later = (a: string | null, b: string | null) => ((a ?? "") >= (b ?? "") ? a : b);

/**
 * Formun firması. İki tarafta da vergi numarası varsa ona, yoksa ada bakılır.
 * `aliases`: firmanın faturalarında geçen diğer adlar.
 */
export function formFirmFinder(
  firms: Pick<Firm, "id" | "ad">[],
  aliases: { firmId: string; ad: string }[] = []
): (form: Pick<FormInfo, "buyerVknTckn" | "musteriAdi">) => string | null {
  const ids = new Set(firms.map((f) => f.id));
  const byName = new Map<string, string>();
  for (const { firmId, ad } of [...firms.map((f) => ({ firmId: f.id, ad: f.ad })), ...aliases]) {
    const name = fold(ad);
    if (name && ids.has(firmId) && !byName.has(name)) byName.set(name, firmId);
  }
  return (form) => {
    const numbered = firmIdOf(form.buyerVknTckn ?? "", "");
    const hasNumber = numbered.startsWith("vkn:");
    if (hasNumber && ids.has(numbered)) return numbered;
    const named = byName.get(fold(form.musteriAdi ?? "")) ?? null;
    return named && hasNumber && named.startsWith("vkn:") ? null : named;
  };
}

/**
 * Firmaların son gidişi. Ajandada yapılmış ziyareti olan firmada ziyaretler ve
 * imzalı formlar; olmayanda imzalı form ile son fatura (tahmin).
 */
export function lastVisits(input: {
  firms: Pick<Firm, "id" | "sonFatura">[];
  visits: Visit[];
  forms: FormInfo[];
  firmOfForm: (form: FormInfo) => string | null;
}): Map<string, string | null> {
  const visited = new Map<string, string | null>();
  for (const v of input.visits) {
    if (alive(v) && v.firmId && v.durum === "yapildi") visited.set(v.firmId, later(visited.get(v.firmId) ?? null, v.tarih));
  }
  const signed = new Map<string, string | null>();
  for (const f of input.forms) {
    if (f.status !== "signed") continue;
    const day = isDay(f.bitisTarihi) ? f.bitisTarihi : f.tarih;
    const id = isDay(day) ? input.firmOfForm(f) : null;
    if (id) signed.set(id, later(signed.get(id) ?? null, day));
  }
  return new Map(
    input.firms.map(({ id, sonFatura }) => {
      const guess = visited.has(id) ? visited.get(id)! : isDay(sonFatura) ? sonFatura : null;
      return [id, later(guess, signed.get(id) ?? null)];
    })
  );
}

/** Seçilmemişse aylık; eski kayıtta yalnız "her ay gidilir mi" bilgisi vardır. */
export function siklikOf(prefs: FirmPrefs | undefined): Siklik | null {
  if (prefs?.siklik !== undefined) return prefs.siklik;
  return prefs?.aylik === false ? null : "aylik";
}

/** Verilen gidişten sonraki sıra. */
export function nextVisit(from: string, siklik: Siklik): string {
  const step = STEPS[siklik];
  return "gun" in step ? addDays(from, step.gun) : sameDayInMonth(from, addMonths(monthOf(from), step.ay));
}

export function toAgendaFirms(
  records: FirmRecord[],
  prefs: ReadonlyMap<string, FirmPrefs>,
  last: ReadonlyMap<string, string | null>
): AgendaFirm[] {
  return records.map(({ firm, addresses }) => ({
    id: firm.id,
    ad: firm.ad,
    telefon: firm.telefon,
    adres: addresses[0] ? [addresses[0].adres, addresses[0].ilce, addresses[0].sehir].filter(Boolean).join(", ") : "",
    siklik: siklikOf(prefs.get(firm.id)),
    bekliyor: prefs.get(firm.id)?.bekliyor ?? null,
    sonGidis: last.get(firm.id) ?? null,
  }));
}

/** Günün kayıtları: saatliler saat sırasında önde, saatsizler yazılış sırasında. */
export function dayVisits(visits: Visit[], day: string): Visit[] {
  const key = (v: Visit) => `${v.saat || "99"} ${v.createdAt} ${v.id}`;
  return visits.filter((v) => alive(v) && v.tarih === day).sort((a, b) => (key(a) < key(b) ? -1 : 1));
}

/** Yapılmadan geçen son 30 günün ziyaretleri, eskiden yeniye. */
export function leftovers(visits: Visit[], today: string): Visit[] {
  const from = addDays(today, -LEFTOVER_DAYS);
  return visits
    .filter((v) => alive(v) && v.durum === "planlandi" && v.tarih < today && v.tarih >= from)
    .sort((a, b) => (`${a.tarih} ${a.createdAt}` < `${b.tarih} ${b.createdAt}` ? -1 : 1));
}

/**
 * "Ayı hazırla": düzenli gidilen firmaların o aya düşen günleri. Son gidişten,
 * varsa ondan sonraki planlı ziyaretten sayılır. O aya yazılmış ya da o aydan
 * silinmiş kayıt da sayıldığı için yeniden çalıştırılınca yalnız eksikler çıkar.
 * Elle bekletilen ve sırası çoktan geçmiş firma yazılmaz.
 */
export function planMonth(input: {
  today: string;
  month: string;
  firms: AgendaFirm[];
  visits: Visit[];
  deleted?: Visit[];
  offDays: readonly number[];
}): { firm: AgendaFirm; tarih: string }[] {
  const { today, month, firms, visits, deleted = [], offDays } = input;
  const known = new Map<string, string | null>();
  const count = (v: Visit) => {
    if (v.firmId) known.set(v.firmId, later(known.get(v.firmId) ?? null, v.tarih));
  };
  visits.filter((v) => alive(v) && (monthOf(v.tarih) === month || (v.tarih >= today && monthOf(v.tarih) < month))).forEach(count);
  deleted.filter((v) => !v.geriAlindi && monthOf(v.tarih) === month).forEach(count);

  const previous = addMonths(month, -1);
  return firms.flatMap((firm) => {
    const last = later(firm.sonGidis, known.get(firm.id) ?? null);
    if (!firm.siklik || firm.bekliyor || !last) return [];
    const out: { firm: AgendaFirm; tarih: string }[] = [];
    let due = nextVisit(last, firm.siklik);
    // Geçen ay gidilmiş haftalık/15 günlük firmanın kaçan sırası atlanır, sonrakiler yazılır.
    while (monthOf(due) < month && monthOf(last) === previous) due = nextVisit(due, firm.siklik);
    for (; monthOf(due) === month; due = nextVisit(due, firm.siklik)) {
      out.push({ firm, tarih: nearestWorkDay(due, offDays) });
    }
    return out;
  });
}

/**
 * Bekleyenler: elle bekletilenler ve sırası gelmiş ama günü olmayan firmalar.
 * Aylık ve daha seyrek gidilen, sırasının geldiği ayın başında; daha sık
 * gidilen o haftanın başında düşer. En eski gidiş üstte, hiç gidilmemiş olan en başta.
 */
export function waitingList(input: { today: string; firms: AgendaFirm[]; visits: Visit[] }): WaitingItem[] {
  const { today, firms, visits } = input;
  const oldest = addMonths(monthOf(today), -OVERDUE_MONTHS);
  const weekEnd = weekOf(today)[6];
  const isDue = (last: string, siklik: Siklik) => {
    const due = nextVisit(last, siklik);
    if (monthOf(due) < oldest) return false;
    return "gun" in STEPS[siklik] ? due <= weekEnd : monthOf(due) <= monthOf(today);
  };
  const missed = new Set(leftovers(visits, today).map((v) => v.id));
  const planned = new Set(
    visits
      .filter((v) => alive(v) && v.durum === "planlandi" && (v.tarih >= today || missed.has(v.id)))
      .map((v) => v.firmId)
  );
  const out: WaitingItem[] = [];
  for (const firm of firms) {
    if (firm.bekliyor) out.push({ firm, reason: "elle" });
    else if (firm.siklik && firm.sonGidis && !planned.has(firm.id) && isDue(firm.sonGidis, firm.siklik)) {
      out.push({ firm, reason: "siklik" });
    }
  }
  const key = ({ firm }: WaitingItem) => `${firm.sonGidis ?? ""} ${fold(firm.ad)}`;
  return out.sort((a, b) => (key(a) < key(b) ? -1 : 1));
}

/** Seçili ayda taslak varsa "onayla"; ayın son 7 gününde yazılacak firma varsa "hazırla". */
export function monthAction(input: {
  today: string;
  selected: string;
  firms: AgendaFirm[];
  visits: Visit[];
  deleted?: Visit[];
  offDays: readonly number[];
}): MonthAction {
  const { selected, ...rest } = input;
  const { today } = rest;
  const drafts = rest.visits.filter((v) => alive(v) && v.taslak && monthOf(v.tarih) === monthOf(selected)).length;
  if (drafts) return { kind: "onayla", month: monthOf(selected), count: drafts };
  const current = monthOf(today);
  if (Number(today.slice(8, 10)) <= daysInMonth(current) - PREPARE_DAYS) return null;
  const month = addMonths(current, 1);
  const count = planMonth({ month, ...rest }).length;
  return count ? { kind: "hazirla", month, count } : null;
}

/** İmzalanan formun ziyareti: açıldığı kart, yoksa firmanın o günkü planlı ziyareti. */
export function visitForForm(
  form: Pick<TreatmentForm, "visitId" | "tarih" | "bitisTarihi">,
  firmId: string | null,
  visits: Visit[]
): Visit | null {
  const open = visits.filter((v) => alive(v) && v.durum === "planlandi");
  const linked = form.visitId ? visits.find((v) => v.id === form.visitId && alive(v)) : undefined;
  if (linked) return linked.durum === "planlandi" ? linked : null;
  const end = isDay(form.bitisTarihi) ? form.bitisTarihi : form.tarih;
  return (firmId && open.find((v) => v.firmId === firmId && v.tarih >= form.tarih && v.tarih <= end)) || null;
}
