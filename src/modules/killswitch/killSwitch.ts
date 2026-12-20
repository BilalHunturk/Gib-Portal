import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";

import { disconnectDrive } from "../backup/driveBackup";
import { ensureBackupTables } from "../backup/backupStore";
import { getDatabase } from "../../storage/database";
import { inWriteQueue } from "../../storage/writeQueue";
import { stopImport } from "../firms/firmImporter";
import { FLAG_URL, LockState, RemoteFlag, decide, parseFlag } from "./killSwitchPlan";

/**
 * Uzaktan imha. Bayrak GitHub Pages'te durur (killSwitchPlan.ts). Eşleşen bir
 * parola görülünce telefondaki tüm veri silinir ve uygulama kilitlenir.
 * Drive'a yüklenmiş yedek dosyalarına dokunulmaz.
 */

const LOCK_KEY = "gib_imha_durum";
const FETCH_TIMEOUT_MS = 5000;

/** Silinecek güvenli depo anahtarları (giriş bilgileri ve GİB oturumu). */
const SECURE_KEYS = [
  "gib_remember_me",
  "gib_username",
  "gib_password",
  "gib_active_token_test",
  "gib_active_token_prod",
];

export type GuardResult = "ok" | "locked";

export async function getLockState(): Promise<LockState> {
  try {
    const value = await SecureStore.getItemAsync(LOCK_KEY);
    return value === "bekliyor" || value === "tamam" ? value : "none";
  } catch {
    return "none";
  }
}

export async function fetchFlag(timeoutMs = FETCH_TIMEOUT_MS): Promise<RemoteFlag | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Önbelleğe takılmamak için her istekte farklı bir sorgu değeri eklenir.
    const res = await fetch(`${FLAG_URL}?t=${Date.now()}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return parseFlag(await res.text());
  } catch {
    return null; // ağ yok, zaman aşımı vb.: hiçbir şey değişmez
  } finally {
    clearTimeout(timer);
  }
}

async function wipeDatabase(): Promise<void> {
  await ensureBackupTables();
  const db = getDatabase();
  await db.execAsync("PRAGMA secure_delete = ON");
  const tables = (await db.getAllAsync(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
  )) as Array<{ name: string }>;
  for (const { name } of tables) {
    await db.runAsync(`DELETE FROM "${name.replace(/"/g, '""')}"`);
  }
  await db.execAsync("PRAGMA wal_checkpoint(TRUNCATE)");
  await db.execAsync("VACUUM");
}

async function wipeDirectory(dir: string | null, keep: string[] = []): Promise<void> {
  if (!dir) return;
  const names = await FileSystem.readDirectoryAsync(dir).catch(() => [] as string[]);
  for (const name of names) {
    if (keep.includes(name)) continue;
    await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
  }
}

async function wipeSecureStore(): Promise<void> {
  for (const key of SECURE_KEYS) {
    await SecureStore.deleteItemAsync(key);
  }
}

/**
 * Telefondaki tüm veriyi siler. Önce "bekliyor" işareti konur; adımlardan biri
 * başarısız olursa işaret kalır ve sonraki açılışta silme yeniden denenir.
 */
export async function wipeLocalData(): Promise<boolean> {
  await SecureStore.setItemAsync(LOCK_KEY, "bekliyor");
  // Süren firma aktarımı silinen tablolara yeniden yazmasın.
  stopImport();

  const steps: Array<[string, () => Promise<void>]> = [
    ["Drive bağlantısı", disconnectDrive],
    // Aktarımın yarım kalan yazması bitsin, sonra silinsin.
    ["veritabanı", () => inWriteQueue(wipeDatabase)],
    // SQLite klasörü açık veritabanını tutar; satırlar yukarıda silindi.
    ["dosyalar", () => wipeDirectory(FileSystem.documentDirectory, ["SQLite"])],
    ["önbellek", () => wipeDirectory(FileSystem.cacheDirectory)],
    ["giriş bilgileri", wipeSecureStore],
  ];

  let ok = true;
  for (const [label, step] of steps) {
    try {
      await step();
    } catch (err) {
      ok = false;
      console.warn(`İmha adımı başarısız (${label})`, err);
    }
  }
  if (ok) await SecureStore.setItemAsync(LOCK_KEY, "tamam");
  return ok;
}

let inFlight: Promise<GuardResult> | null = null;

/** Bayrağa bakar, gerekirse siler/kilidi açar. Hata fırlatmaz. */
export function runKillSwitchCheck(): Promise<GuardResult> {
  if (!inFlight) {
    let lock: LockState = "none";
    inFlight = (async (): Promise<GuardResult> => {
      lock = await getLockState();
      const flag = lock === "bekliyor" ? null : await fetchFlag();
      const kodHash = flag
        ? await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, flag.v.trim())
        : null;

      const action = decide(flag, kodHash, lock);
      if (action === "wipe") {
        await wipeLocalData();
        return "locked";
      }
      if (action === "unlock") {
        await SecureStore.deleteItemAsync(LOCK_KEY);
        lock = "none";
      }
      return lock === "none" ? "ok" : "locked";
    })()
      .catch((err): GuardResult => {
        console.warn("İmha kontrolü başarısız", err);
        // Kilitliyse (ya da silme başladıysa) hata yüzünden kilit açılmaz.
        return lock === "none" ? "ok" : "locked";
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}
