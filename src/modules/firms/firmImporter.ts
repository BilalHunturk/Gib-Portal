import dayjs from "dayjs";
import { useSyncExternalStore } from "react";

import { GibService, GibSessionExpiredError } from "../../services/gib";
import { mapGibInvoiceDetailToSavedBuyer } from "../buyers/gibInvoiceMapper";
import { listCancelRequestEttns } from "../cancel/cancelRequestStore";
import type { FirmInvoice, ScanWeek } from "./firm.types";
import { finishedWeeks, firmsWithoutDetail, initFirmTables, markDetailFailed, saveDetail, saveWeek } from "./firmDb";
import { refreshWeeks, scanWeeks, toFirmInvoice } from "./firmRules";

/** Bu kadar yıl geriye taranır. */
export const SCAN_YEARS = 5;
/** GİB'i yormamak için istekler arası bekleme. */
const GAP_MS = 500;
const RETRY_WAITS = [5000, 30000];
const MAX_FAILURES_IN_ROW = 4;

export type ImportState = {
  calisiyor: boolean;
  asama: "hafta" | "adres" | null;
  biten: number;
  toplam: number;
  basarisizHafta: number;
  sonuc: "bitti" | "durduruldu" | "oturum" | "gib-hatasi" | "hata" | null;
  mesaj?: string;
};

type ImportGib = Pick<GibService, "getIssuedDocuments" | "getInvoiceDetails"> & { isDemo?: boolean };
type ImportOptions = { today?: () => string; wait?: (ms: number) => Promise<void> };

// ---- Durum (ekranlar dinler) ----

let state: ImportState = { calisiyor: false, asama: null, biten: 0, toplam: 0, basarisizHafta: 0, sonuc: null };
const listeners = new Set<() => void>();

function emit(patch: Partial<ImportState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const getImportState = () => state;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useImportState(): ImportState {
  return useSyncExternalStore(subscribe, getImportState);
}

const finishListeners = new Set<() => void>();

/**
 * Aktarım kendiliğinden bitince çağrılır (ör. yedek almak için). stopImport ile
 * durunca çağrılmaz: uzaktan silme sırasında yarım veri yedeğe gitmesin.
 */
export function onImportFinished(listener: () => void) {
  finishListeners.add(listener);
  return () => void finishListeners.delete(listener);
}

// ---- Çalıştırma ----

const todayText = () => dayjs().format("YYYY-MM-DD");
const gibDate = (day: string) => dayjs(day).format("DD/MM/YYYY");

let running: Promise<void> | null = null;
let stopped = false;
let wake: (() => void) | null = null;

/** Bekleme, stopImport çağrılınca hemen biter. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    wake = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}

class Finish extends Error {
  constructor(readonly sonuc: NonNullable<ImportState["sonuc"]>, readonly mesaj?: string) {
    super(sonuc);
  }
}

/** Aktarımı durdurur; yoldaki cevap kaydedilmez, biten haftalar kalır. */
export function stopImport(): void {
  if (!running) return;
  stopped = true;
  wake?.();
}

/** Yenilemenin kapsamadığı, henüz alınamamış haftaların sayısı. */
export async function countMissingWeeks(today: string = todayText()): Promise<number> {
  const done = await finishedWeeks();
  const recent = new Set(refreshWeeks(today).map((w) => w.start));
  return scanWeeks(today, SCAN_YEARS).filter((w) => !done.has(w.start) && !recent.has(w.start)).length;
}

/**
 * Bitmemiş haftaları ve son 35 günü tarar, sonra adresi olmayan firmaların
 * son faturasını okur. GİB'de hiçbir şey değiştirmez. Çalışan aktarım varsa onu döner.
 */
export function startImport(gib: ImportGib, options: ImportOptions = {}): Promise<void> {
  // Örnek firmalar kaydedilmesin; ekranlar bunun yerine showDemoFirms kullanır.
  if (gib.isDemo) return Promise.reject(new Error("Deneme modunda firma aktarılmaz."));
  if (!running) {
    stopped = false;
    emit({ calisiyor: true, asama: "hafta", biten: 0, toplam: 0, basarisizHafta: 0, sonuc: null, mesaj: undefined });
    running = runImport(gib, (options.today ?? todayText)(), options.wait ?? sleep)
      .then(() => emit({ sonuc: "bitti" }))
      .catch((err) => {
        if (err instanceof Finish) emit({ sonuc: err.sonuc, mesaj: err.mesaj });
        else emit({ sonuc: "hata", mesaj: err?.message ?? String(err) });
      })
      .finally(() => {
        running = null;
        wake = null;
        emit({ calisiyor: false, asama: null });
        if (!stopped) finishListeners.forEach((listener) => listener());
      });
  }
  return running;
}

async function runImport(gib: ImportGib, today: string, wait: (ms: number) => Promise<void>): Promise<void> {
  await initFirmTables();

  const checkStopped = () => {
    if (stopped) throw new Finish("durduruldu");
  };

  /** İsteği dener; üç kez olmazsa hatayı döner. Durdurma ve oturum hatası aktarımı bitirir. */
  async function request<T>(call: () => Promise<T>): Promise<{ value: T } | { error: string }> {
    let error = "";
    for (const pause of [GAP_MS, ...RETRY_WAITS]) {
      await wait(pause);
      checkStopped();
      try {
        const value = await call();
        checkStopped();
        return { value };
      } catch (err: any) {
        if (err instanceof Finish) throw err;
        checkStopped();
        if (err instanceof GibSessionExpiredError) throw new Finish("oturum");
        error = err?.message ?? String(err);
      }
    }
    return { error };
  }

  await scanInvoices(gib, today, request);
  await fetchDetails(gib, request);
}

type Request = <T>(call: () => Promise<T>) => Promise<{ value: T } | { error: string }>;

async function weeksToScan(today: string): Promise<ScanWeek[]> {
  const done = await finishedWeeks();
  const recent = new Set(refreshWeeks(today).map((w) => w.start));
  return scanWeeks(today, SCAN_YEARS).filter((w) => recent.has(w.start) || !done.has(w.start));
}

async function scanInvoices(gib: ImportGib, today: string, request: Request): Promise<void> {
  const cancelled = await listCancelRequestEttns();
  const weeks = await weeksToScan(today);
  let failedInRow = 0;
  emit({ asama: "hafta", biten: 0, toplam: weeks.length });

  for (const [index, week] of weeks.entries()) {
    const result = await request(() => gib.getIssuedDocuments(gibDate(week.start), gibDate(week.end)));
    if ("value" in result) {
      const invoices = result.value
        .map((doc) => toFirmInvoice(doc, week.start, cancelled))
        .filter((i): i is FirmInvoice => i !== null);
      // Bugünü içeren haftaya daha fatura eklenebilir.
      await saveWeek(week, invoices, week.end < today);
      failedInRow = 0;
    } else {
      failedInRow += 1;
      emit({ basarisizHafta: state.basarisizHafta + 1 });
      if (failedInRow >= MAX_FAILURES_IN_ROW) throw new Finish("gib-hatasi", result.error);
    }
    emit({ biten: index + 1 });
  }
}

async function fetchDetails(gib: ImportGib, request: Request): Promise<void> {
  const targets = await firmsWithoutDetail();
  // Hata firmaya mı GİB'e mi ait, sonraki cevap gelince anlaşılır; o zamana kadar işaretlenmez.
  let unanswered: typeof targets = [];
  const markUnanswered = async () => {
    for (const target of unanswered) await markDetailFailed(target.firmId, target.ettn);
    unanswered = [];
  };
  emit({ asama: "adres", biten: 0, toplam: targets.length });

  for (const [index, target] of targets.entries()) {
    const result = await request(() => gib.getInvoiceDetails(target.ettn));
    if ("value" in result) {
      await markUnanswered();
      if (result.value) {
        await saveDetail(target.firmId, target.ettn, mapGibInvoiceDetailToSavedBuyer(result.value));
      } else {
        await markDetailFailed(target.firmId, target.ettn);
      }
    } else {
      unanswered.push(target);
      if (unanswered.length >= MAX_FAILURES_IN_ROW) throw new Finish("gib-hatasi", result.error);
    }
    emit({ biten: index + 1 });
  }
  await markUnanswered();
}
