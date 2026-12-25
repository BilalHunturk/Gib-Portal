import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";

import { listPlans } from "../plan/planDb";
import { planPdfUri } from "../plan/planPdf";
import { ensureFormPdf, treatmentPdfName } from "../treatment/formPdf";
import { getFirmProfile, getForm, listForms, saveForm } from "../treatment/treatmentDb";
import type { TreatmentForm } from "../treatment/treatment.types";
import {
  DATA_FOLDER,
  ROOT_FOLDER,
  SyncRow,
  appDataFileName,
  dataFolderPath,
  formBackupState,
  formDataFileName,
  formIdFromDataFileName,
  isAppDataFile,
  parseAppData,
  parseFormBackup,
  pdfFolderPath,
  pdfVersion,
  planPdfFolderPath,
  pendingTasks,
  restoreDecision,
  serializeFormBackup,
  syncKey,
  type FormBackupState,
} from "./backupPlan";
import {
  ChangeMark,
  DriveMeta,
  changeMark,
  clearSyncRows,
  deleteSyncRow,
  dumpAppData,
  getDriveMeta,
  loadSyncRows,
  readDeletedNumbers,
  restoreAppData,
  saveSyncRow,
  updateDriveMeta,
} from "./backupStore";
import { DriveApi, DriveError, createDriveApi } from "./driveApi";
import { connectGoogle, disconnectGoogle, getDriveToken, invalidateDriveToken } from "./driveAuth";

/**
 * Ek-1 formlarının, risk analizlerinin ve tekliflerin Google Drive yedeği.
 * - runBackup: imzalı formların PDF'ini ve verisini, risk analizi PDF'lerini,
 *   değişmişse uygulama verisini (teklifler ve risk analizleri dahil) yükler. Sık çağrılır; yüklenecek bir şey yoksa ağa çıkmaz.
 * - reconcile: Drive'daki yedeği telefona birleştirir (geri yükleme). Bağlanınca
 *   ve "Drive'dan geri yükle" ile çalışır; telefondaki daha yeni kayıtları ezmez.
 */

export type BackupStatus = {
  connected: boolean;
  email?: string;
  running: boolean;
  /** Ekranda gösterilecek o anki iş ("3/12 yükleniyor" gibi). */
  progress?: string;
  pendingForms: number;
  lastSuccessAt?: string;
  lastError?: string;
};

let status: BackupStatus = { connected: false, running: false, pendingForms: 0 };
const listeners = new Set<(s: BackupStatus) => void>();

function emit(patch: Partial<BackupStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((fn) => fn(status));
}

export function getBackupStatus(): BackupStatus {
  return status;
}

export function subscribeBackupStatus(fn: (s: BackupStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function fromMeta(meta: DriveMeta): Partial<BackupStatus> {
  return {
    connected: Boolean(meta.email),
    email: meta.email,
    lastSuccessAt: meta.lastSuccessAt,
    lastError: meta.lastError,
  };
}

function api(): DriveApi {
  return createDriveApi({ get: getDriveToken, invalidate: invalidateDriveToken });
}

/** Yedek işleri sırayla çalışır (yükleme ile geri yükleme çakışmaz). */
let chain: Promise<unknown> = Promise.resolve();
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const next = chain.then(job, job);
  chain = next.catch(() => undefined);
  return next;
}

async function countPending(): Promise<number> {
  const [forms, sync] = await Promise.all([listForms(), loadSyncRows()]);
  return new Set(pendingTasks(forms, sync).map((t) => t.formId)).size;
}

/** Uygulama açılışında: kayıtlı bağlantı durumunu ve bekleyen sayısını yükler. */
export async function initDriveBackup(): Promise<BackupStatus> {
  const meta = await getDriveMeta();
  emit({ ...fromMeta(meta), pendingForms: meta.email ? await countPending() : 0 });
  return status;
}

export async function connectDrive(): Promise<boolean> {
  const account = await connectGoogle();
  if (!account) return false;
  const meta = await getDriveMeta();
  // Başka bir hesaba geçildiyse eski hesabın dosya kimlikleri geçersizdir.
  if (meta.previousEmail && meta.previousEmail !== account.email) {
    await clearSyncRows();
  }
  const next = await updateDriveMeta({
    email: account.email,
    previousEmail: account.email,
    connectedAt: new Date().toISOString(),
    lastError: undefined,
    restorePending: true,
  });
  emit(fromMeta(next));
  return true;
}

export async function disconnectDrive(): Promise<void> {
  await exclusive(async () => {
    await disconnectGoogle();
    const meta = await getDriveMeta();
    await updateDriveMeta(null);
    await updateDriveMeta({ previousEmail: meta.email ?? meta.previousEmail, deviceId: meta.deviceId });
    emit({ connected: false, email: undefined, pendingForms: 0, lastError: undefined, lastSuccessAt: undefined });
  });
}

// ---- Klasör ve dosya yardımcıları ----

async function rememberSync(sync: Map<string, SyncRow>, key: string, fileId: string, version: string) {
  const row: SyncRow = { key, fileId, version, syncedAt: new Date().toISOString() };
  sync.set(key, row);
  await saveSyncRow(row);
}

async function forgetFolders(sync: Map<string, SyncRow>, path: string[]) {
  for (let i = 1; i <= path.length; i++) {
    const key = syncKey.folder(path.slice(0, i));
    sync.delete(key);
    await deleteSyncRow(key);
  }
}

async function ensureFolder(drive: DriveApi, sync: Map<string, SyncRow>, path: string[]): Promise<string> {
  let parent = "root";
  for (let i = 0; i < path.length; i++) {
    const key = syncKey.folder(path.slice(0, i + 1));
    const cached = sync.get(key)?.fileId;
    if (cached) {
      parent = cached;
      continue;
    }
    const id = (await drive.findFolder(path[i], parent)) ?? (await drive.createFolder(path[i], parent));
    await rememberSync(sync, key, id, "");
    parent = id;
  }
  return parent;
}

const isNotFound = (err: unknown) => err instanceof DriveError && err.status === 404;

/** Dosya daha önce yüklendiyse içeriğini günceller; yoksa (veya Drive'dan silinmişse) yeniden oluşturur. */
async function putFile(
  drive: DriveApi,
  sync: Map<string, SyncRow>,
  key: string,
  folder: string[],
  name: string,
  mimeType: string,
  upload: (fileId: string) => Promise<void>
): Promise<string> {
  const existing = sync.get(key)?.fileId;
  if (existing) {
    try {
      await upload(existing);
      return existing;
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  }
  let fileId: string;
  try {
    fileId = await drive.createFile(name, await ensureFolder(drive, sync, folder), mimeType);
  } catch (err) {
    if (!isNotFound(err)) throw err;
    await forgetFolders(sync, folder); // klasör Drive'dan silinmiş
    fileId = await drive.createFile(name, await ensureFolder(drive, sync, folder), mimeType);
  }
  // Kimlik hemen kaydedilir: içerik yüklemesi yarıda kalırsa aynı dosya tamamlanır.
  await rememberSync(sync, key, fileId, "");
  await upload(fileId);
  return fileId;
}

// ---- Yükleme ----

async function uploadForm(drive: DriveApi, sync: Map<string, SyncRow>, task: { kind: "pdf" | "data"; formId: string; version: string }) {
  const form = await getForm(task.formId);
  if (!form) return;

  if (task.kind === "pdf") {
    const profile = form.firmSnapshot ?? (await getFirmProfile());
    const path = await ensureFormPdf(form, profile);
    if (path !== form.pdfPath) await saveForm({ ...form, pdfPath: path });
    const key = syncKey.pdf(form.id);
    const fileId = await putFile(drive, sync, key, pdfFolderPath(form), treatmentPdfName(form), "application/pdf", (id) =>
      drive.uploadLocalFile(id, path, "application/pdf")
    );
    await rememberSync(sync, key, fileId, task.version);
    return;
  }

  const key = syncKey.data(form.id);
  const text = serializeFormBackup(form, sync.get(syncKey.pdf(form.id))?.fileId, new Date());
  const fileId = await putFile(drive, sync, key, dataFolderPath(), formDataFileName(form.id), "application/json", (id) =>
    drive.uploadText(id, text, "application/json")
  );
  await rememberSync(sync, key, fileId, task.version);
}

const fileExists = async (uri: string) => (await FileSystem.getInfoAsync(uri)).exists;

/** Risk analizi PDF'leri üretildikten sonra değişmez; her biri bir kez yüklenir. */
async function uploadPlanPdfs(drive: DriveApi, sync: Map<string, SyncRow>) {
  for (const plan of await listPlans()) {
    for (const pdf of plan.pdfs ?? []) {
      const key = syncKey.planPdf(pdf.id);
      if (sync.get(key)?.version === pdf.hash) continue;
      const uri = planPdfUri(plan.id, pdf);
      if (!(await fileExists(uri))) continue; // telefonda dosyası yoksa yüklenecek bir şey yok
      const fileId = await putFile(drive, sync, key, planPdfFolderPath(), pdf.dosya, "application/pdf", (id) =>
        drive.uploadLocalFile(id, uri, "application/pdf")
      );
      await rememberSync(sync, key, fileId, pdf.hash);
    }
  }
}

/** Geri gelen risk analizlerinin telefonda olmayan PDF'lerini indirir. */
async function restorePlanPdfs(drive: DriveApi, sync: Map<string, SyncRow>, root: string) {
  const path = planPdfFolderPath();
  const folder = await drive.findFolder(path[path.length - 1], root);
  if (!folder) return;
  await rememberSync(sync, syncKey.folder(path), folder, "");
  const files = new Map((await drive.listChildren(folder)).map((f) => [f.name, f.id]));
  for (const plan of await listPlans()) {
    for (const pdf of plan.pdfs ?? []) {
      const fileId = files.get(pdf.dosya);
      if (!fileId) continue;
      const uri = planPdfUri(plan.id, pdf);
      try {
        if (!(await fileExists(uri))) {
          await FileSystem.makeDirectoryAsync(uri.slice(0, uri.lastIndexOf("/")), { intermediates: true });
          await drive.downloadToFile(fileId, uri);
        }
        await rememberSync(sync, syncKey.planPdf(pdf.id), fileId, pdf.hash);
      } catch (err) {
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
        console.warn("risk analizi PDF'i indirilemedi", err);
      }
    }
  }
}

async function deviceId(): Promise<string> {
  const saved = (await getDriveMeta()).deviceId;
  if (saved) return saved;
  const id = Crypto.randomUUID().slice(0, 8);
  await updateDriveMeta({ deviceId: id });
  return id;
}

async function uploadAppData(drive: DriveApi, sync: Map<string, SyncRow>) {
  const tables = await dumpAppData();
  const body = JSON.stringify(tables);
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, body);
  if (sync.get(syncKey.appData)?.version === hash) return;
  const text = JSON.stringify({ v: 1, savedAt: new Date().toISOString(), tables });
  const fileId = await putFile(drive, sync, syncKey.appData, dataFolderPath(), appDataFileName(await deviceId()), "application/json", (id) =>
    drive.uploadText(id, text, "application/json")
  );
  await rememberSync(sync, syncKey.appData, fileId, hash);
}

async function recordError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const meta = await updateDriveMeta({ lastError: message, lastErrorAt: new Date().toISOString() }).catch(() => null);
  emit({ ...(meta ? fromMeta(meta) : { lastError: message }), running: false, progress: undefined });
}

/**
 * Her şeyin yedekli olduğu görüldüğünde veritabanının değişim işareti. İşaret
 * aynıysa bütün veriyi yeniden okuyup karşılaştırmaya gerek yoktur.
 */
let cleanAt: ChangeMark | null = null;

/** Bekleyen her şeyi yükler. Bağlı değilse hiçbir şey yapmaz. */
export function runBackup(): Promise<number> {
  return exclusive(async () => {
    const meta = await getDriveMeta();
    if (!meta.email) return 0;
    emit({ running: true, progress: "Kontrol ediliyor…" });
    cleanAt = null;
    try {
      // Bağlanırken yarıda kalan geri yükleme önce tamamlanır; olmazsa hiçbir şey yüklenmez.
      if (meta.restorePending) await mergeFromDrive();
      const startedAt = await changeMark();
      const drive = api();
      const [forms, sync] = await Promise.all([listForms(), loadSyncRows()]);
      const tasks = pendingTasks(forms, sync);
      const total = new Set(tasks.map((t) => t.formId)).size;
      const done = new Set<string>();
      for (const task of tasks) {
        emit({ progress: `${Math.min(done.size + 1, total)}/${total} form yükleniyor…`, pendingForms: total - done.size });
        await uploadForm(drive, sync, task);
        if (task.kind === "data") done.add(task.formId);
      }
      await uploadPlanPdfs(drive, sync);
      await uploadAppData(drive, sync);
      const next = await updateDriveMeta({ lastSuccessAt: new Date().toISOString(), lastError: undefined });
      emit({ ...fromMeta(next), running: false, progress: undefined, pendingForms: await countPending() });
      // Tek değişiklik yukarıdaki "son yedek" kaydıysa bu sırada başka bir şey yazılmamıştır.
      const endedAt = await changeMark();
      if (endedAt.own === startedAt.own + 1 && endedAt.others === startedAt.others) cleanAt = endedAt;
      return total;
    } catch (err) {
      await recordError(err);
      emit({ pendingForms: await countPending().catch(() => status.pendingForms) });
      throw err;
    }
  });
}

/** Arka planda yedekle; hatayı ekranda durum olarak gösterir, fırlatmaz. */
export function requestBackup(): void {
  (async () => {
    const clean = cleanAt;
    if (clean) {
      const now = await changeMark();
      if (now.own === clean.own && now.others === clean.others) return;
    }
    await runBackup();
  })().catch((err) => console.warn("Drive yedeği", err?.message ?? err));
}

// ---- Geri yükleme ----

/** `documents`: gelen teklif ve risk analizi sayısı; diğerleri Ek-1 formu. */
export type RestoreResult = { found: boolean; added: number; updated: number; documents: number };

async function downloadPdf(drive: DriveApi, fileId: string, form: TreatmentForm): Promise<string | undefined> {
  const dir = `${FileSystem.documentDirectory}treatment/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const target = dir + treatmentPdfName(form);
  try {
    await drive.downloadToFile(fileId, target);
    return target;
  } catch (err) {
    // PDF indirilemezse formun verisinden yeniden üretilir (ensureFormPdf).
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
    console.warn("yedek PDF indirilemedi", err);
    return undefined;
  }
}

/** Yedeğin tamamı alındıktan sonra yüklemeye izin verilir. */
async function mergeFromDrive(): Promise<RestoreResult> {
  emit({ running: true, progress: "Drive'daki yedek aranıyor…" });
  const result = await readDriveBackup();
  await updateDriveMeta({ restorePending: false });
  return result;
}

async function readDriveBackup(): Promise<RestoreResult> {
  const drive = api();
  const sync = await loadSyncRows();
  const root = await drive.findFolder(ROOT_FOLDER, "root");
  const dataFolder = root ? await drive.findFolder(DATA_FOLDER, root) : null;
  if (!root || !dataFolder) {
    return { found: false, added: 0, updated: 0, documents: 0 };
  }
  await rememberSync(sync, syncKey.folder([ROOT_FOLDER]), root, "");
  await rememberSync(sync, syncKey.folder(dataFolderPath()), dataFolder, "");

  const files = await drive.listChildren(dataFolder);

  let documents = 0;
  // Telefonda olan kayıt korunduğu için en yeni dosya önce alınır.
  const appFiles = files
    .filter((f) => isAppDataFile(f.name))
    .sort((a, b) => ((a.modifiedTime ?? "") < (b.modifiedTime ?? "") ? 1 : -1));
  for (const file of appFiles) {
    const app = parseAppData(await drive.downloadText(file.id));
    if (app) documents += await restoreAppData(app);
  }
  await restorePlanPdfs(drive, sync, root);

  const deleted = new Set(await readDeletedNumbers());
  const local = new Map((await listForms()).map((f) => [f.id, f]));
  const formFiles = files.filter((f) => formIdFromDataFileName(f.name));
  let added = 0;
  let updated = 0;

  for (let i = 0; i < formFiles.length; i++) {
    const file = formFiles[i];
    const formId = formIdFromDataFileName(file.name)!;
    const mine = local.get(formId);
    // Bu telefonun yüklediği dosya: telefondaki kayıt zaten kaynağı.
    if (mine && sync.get(syncKey.data(formId))?.fileId === file.id) continue;

    emit({ progress: `${i + 1}/${formFiles.length} yedek okunuyor…` });
    const backup = parseFormBackup(await drive.downloadText(file.id));
    if (!backup || backup.form.id !== formId) continue;

    // Dosya kimlikleri her durumda kaydedilir; sonraki yüklemeler kopya oluşturmaz.
    const decision = restoreDecision(mine, backup.form, deleted);
    if (decision !== "skip") {
      const pdfPath = backup.pdfFileId ? await downloadPdf(drive, backup.pdfFileId, backup.form) : undefined;
      await saveForm({ ...backup.form, pdfPath });
      if (decision === "insert") added++;
      else updated++;
    }
    const sameAsPhone = decision !== "skip" || mine?.updatedAt === backup.form.updatedAt;
    await rememberSync(sync, syncKey.data(formId), file.id, sameAsPhone ? backup.form.updatedAt : "");
    if (backup.pdfFileId) {
      await rememberSync(sync, syncKey.pdf(formId), backup.pdfFileId, pdfVersion(backup.form));
    }
  }

  return { found: true, added, updated, documents };
}

/** Drive'daki yedeği telefona birleştirir. Telefondaki daha yeni kayıtlar korunur. */
export function reconcile(): Promise<RestoreResult> {
  return exclusive(async () => {
    const meta = await getDriveMeta();
    if (!meta.email) throw new Error("Önce Google hesabını bağlayın.");
    try {
      const result = await mergeFromDrive();
      emit({ running: false, progress: undefined, pendingForms: await countPending() });
      return result;
    } catch (err) {
      await recordError(err);
      throw err;
    }
  });
}

/** Arşiv kartları için formların yedek durumu (bağlı değilse boş). */
export async function backupStates(forms: TreatmentForm[]): Promise<Map<string, FormBackupState>> {
  if (!status.connected) return new Map();
  const sync = await loadSyncRows();
  return new Map(forms.map((f) => [f.id, formBackupState(f, sync)]));
}
