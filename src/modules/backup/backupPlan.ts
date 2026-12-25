import type { TreatmentForm } from "../treatment/treatment.types";

/**
 * Drive yedeğinin saf (ağ/veritabanı olmadan test edilebilen) kuralları:
 * klasör düzeni, hangi dosyanın yüklenmesi gerektiği, geri yüklemede hangi
 * formun alınacağı.
 */

export const ROOT_FOLDER = "Ek-1 Formları";
export const DATA_FOLDER = "_uygulama-verisi (silmeyin)";

/**
 * Uygulama verisinin dosyası. Her telefon yalnız kendi dosyasına yazar; aynı hesaba
 * bağlı iki telefon birbirinin kayıtlarını ezmez. Geri yüklemede hepsi birleşir.
 */
export const appDataFileName = (deviceId: string) => `uygulama-verisi-${deviceId}.json`;

/** Eski sürümün tek dosyası ("uygulama-verisi.json") da sayılır. */
export const isAppDataFile = (name: string) => /^uygulama-verisi(-[^/]+)?\.json$/.test(name);

const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

/** "Ek-1 Formları / 2026 / 11-Kasım" — formun uygulama (başlangıç) tarihine göre. */
export function pdfFolderPath(form: TreatmentForm): string[] {
  const source = [form.tarih, form.signedAt, form.createdAt].find((d) => /^\d{4}-\d{2}/.test(d ?? "")) ?? "";
  const year = source.slice(0, 4);
  const month = Number(source.slice(5, 7));
  if (!year || !(month >= 1 && month <= 12)) return [ROOT_FOLDER, "Tarihsiz"];
  return [ROOT_FOLDER, year, `${String(month).padStart(2, "0")}-${MONTHS[month - 1]}`];
}

export function dataFolderPath(): string[] {
  return [ROOT_FOLDER, DATA_FOLDER];
}

/** Risk analizi ve kroki PDF'leri; dosya adında belge no, müşteri ve tarih var. */
export function planPdfFolderPath(): string[] {
  return [ROOT_FOLDER, "Risk Analizleri"];
}

export function formDataFileName(formId: string): string {
  return `form-${formId}.json`;
}

/** "form-<id>.json" → id; başka dosya ise null. */
export function formIdFromDataFileName(name: string): string | null {
  const m = /^form-(.+)\.json$/.exec(name);
  return m ? m[1] : null;
}

export const syncKey = {
  pdf: (formId: string) => `pdf:${formId}`,
  data: (formId: string) => `data:${formId}`,
  planPdf: (pdfId: string) => `plan-pdf:${pdfId}`,
  /** Eski "app-data" anahtarı ortak dosyayı gösterirdi; telefonun kendi dosyası ayrı tutulur. */
  appData: "app-data-phone",
  folder: (path: string[]) => `folder:${path.join("/")}`,
};

export type SyncRow = { key: string; fileId: string; version: string; syncedAt: string };

/** İmzalı PDF imzadan sonra değişmez; sürümü numara + imza anıdır. */
export function pdfVersion(form: TreatmentForm): string {
  return `${form.formNo ?? ""}|${form.signedAt ?? ""}`;
}

/** Veri her kayıtta (iptal, faturaya bağlama…) değişebilir. */
export function dataVersion(form: TreatmentForm): string {
  return form.updatedAt;
}

export type BackupTask = { kind: "pdf" | "data"; formId: string; version: string };

/** Taslaklar yedeklenmez; imzalanmış (sonradan iptal edilmiş olsa da) formlar yedeklenir. */
export function isBackedUpForm(form: TreatmentForm): boolean {
  return form.status !== "draft" && Boolean(form.signedAt);
}

function isSynced(sync: Map<string, SyncRow>, key: string, version: string): boolean {
  const row = sync.get(key);
  return Boolean(row?.fileId) && row!.version === version;
}

/** Yüklenmesi gereken dosyalar; her formda PDF verisinden önce (veri PDF'in Drive kimliğini taşır). */
export function pendingTasks(forms: TreatmentForm[], sync: Map<string, SyncRow>): BackupTask[] {
  const tasks: BackupTask[] = [];
  for (const form of forms) {
    if (!isBackedUpForm(form)) continue;
    const pv = pdfVersion(form);
    const pdfDone = isSynced(sync, syncKey.pdf(form.id), pv);
    if (!pdfDone) tasks.push({ kind: "pdf", formId: form.id, version: pv });
    const dv = dataVersion(form);
    if (!pdfDone || !isSynced(sync, syncKey.data(form.id), dv)) {
      tasks.push({ kind: "data", formId: form.id, version: dv });
    }
  }
  return tasks;
}

export type FormBackupState = "none" | "pending" | "done";

/** Arşiv kartındaki "Drive'da" rozeti için. */
export function formBackupState(form: TreatmentForm, sync: Map<string, SyncRow>): FormBackupState {
  if (!isBackedUpForm(form)) return "none";
  const done =
    isSynced(sync, syncKey.pdf(form.id), pdfVersion(form)) &&
    isSynced(sync, syncKey.data(form.id), dataVersion(form));
  return done ? "done" : "pending";
}

// ---- Dosya biçimleri ----

export type FormBackupFile = { v: 1; savedAt: string; pdfFileId?: string; form: TreatmentForm };

export function serializeFormBackup(form: TreatmentForm, pdfFileId: string | undefined, now: Date): string {
  // Telefona özel dosya yolu yedeğe yazılmaz.
  const { pdfPath: _pdfPath, ...portable } = form;
  const file: FormBackupFile = { v: 1, savedAt: now.toISOString(), pdfFileId, form: portable };
  return JSON.stringify(file);
}

export function parseFormBackup(text: string): FormBackupFile | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed?.v !== 1 || typeof parsed?.form?.id !== "string" || typeof parsed?.form?.updatedAt !== "string") {
      return null;
    }
    return parsed as FormBackupFile;
  } catch {
    return null;
  }
}

/**
 * Uygulama verisi: firma profili, ilaç kataloğu, ayarlar, kayıtlı alıcılar, iptal
 * talepleri, müşteri firmalar ve adresleri, risk analizleri ve teklifler (verilen
 * numaralarıyla), ajanda. Firmaların fatura özetleri yedeklenmez; yeni telefonda GİB'den
 * yeniden taranır.
 */
export const APP_DATA_TABLES = [
  "firm_profile",
  "biocides",
  "app_settings",
  "buyers",
  "cancel_requests",
  "firms",
  "firm_addresses",
  "firm_merges",
  "placement_plans",
  "plan_numbers",
  "offers",
  "offer_numbers",
  "agenda_visits",
  "agenda_firms",
] as const;
export type AppDataTable = (typeof APP_DATA_TABLES)[number];

/** Bu tablolarda iki tarafta da olan kaydın yenisi kalır (id, json, updatedAt). */
export const DOCUMENT_TABLES: readonly AppDataTable[] = ["placement_plans", "offers", "agenda_visits", "agenda_firms"];
export type AppDataFile = { v: 1; savedAt: string; tables: Partial<Record<AppDataTable, Record<string, unknown>[]>> };

export function parseAppData(text: string): AppDataFile | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed?.v !== 1 || typeof parsed?.tables !== "object" || parsed.tables === null) return null;
    return parsed as AppDataFile;
  } catch {
    return null;
  }
}

// ---- Geri yükleme ----

export type RestoreDecision = "insert" | "replace" | "skip";

/**
 * Yedekteki form telefona alınsın mı? Telefonda olmayan alınır (bu telefondan
 * silinmiş numaralar hariç); ikisi de varsa daha yeni olan kalır.
 */
export function restoreDecision(
  local: Pick<TreatmentForm, "updatedAt"> | null | undefined,
  incoming: TreatmentForm,
  deletedNumbers: ReadonlySet<string>
): RestoreDecision {
  if (incoming.status === "draft") return "skip";
  if (!local) {
    return incoming.formNo && deletedNumbers.has(incoming.formNo) ? "skip" : "insert";
  }
  return incoming.updatedAt > local.updatedAt ? "replace" : "skip";
}

/** Silinen form numaraları iki taraftan birleşir; diğer ayarlarda telefondaki değer kalır. */
export function mergeDeletedNumbers(local: string[], incoming: unknown): string[] {
  const extra = Array.isArray(incoming) ? incoming.filter((n): n is string => typeof n === "string") : [];
  return Array.from(new Set([...local, ...extra]));
}
