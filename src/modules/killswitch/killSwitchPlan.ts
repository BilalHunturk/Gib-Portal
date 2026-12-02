/**
 * Uzaktan imha: karar mantığı (saf, test edilebilir).
 *
 * Bayrak, GitHub Pages'teki herkese açık küçük bir JSON dosyasıdır ve içinde
 * amacı belli eden bir şey yazmaz; tek alanı bir "parola" değeridir:
 *   { "v": "1" }                  → normal (parola değil, her değer işe yaramaz)
 *   { "v": "<gizli parola>" }     → telefondaki veriyi sil ve uygulamayı kilitle
 *
 * Parolanın kendisi uygulamada durmaz, yalnızca SHA-256 özeti gömülüdür.
 * Dosyayı yalnızca repo sahibi değiştirebilir.
 */

export const FLAG_URL = "https://bilalhunturk.github.io/gib-portal-site/durum.json";

/** Gizli imha kodunun SHA-256 özeti (küçük harf hex). Kodun kendisi docs/imha-kodu.local.txt içindedir. */
export const KOD_SHA256 = "274f9ac04bc95a170da1434c4e02753c0ef0ebb5116968cbfd83d926f107ba7a";

export type RemoteFlag = { v: string };

/** Telefonda kalıcı durum: "bekliyor" silme başladı ama bitmedi, "tamam" silindi ve kilitli. */
export type LockState = "none" | "bekliyor" | "tamam";

export type KillAction =
  /** Silmeyi başlat (ya da yarım kalanı tamamla) ve kilitle. */
  | "wipe"
  /** Bayrak kapandı; kilidi kaldır. */
  | "unlock"
  /** Bir şey yapma. */
  | "none";

export function parseFlag(text: string): RemoteFlag | null {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== "object" || typeof raw.v !== "string") return null;
    return { v: raw.v };
  } catch {
    return null;
  }
}

/**
 * @param flag     Okunan bayrak; ağ yoksa ya da dosya bozuksa null (hiçbir şey değişmez).
 * @param kodHash  flag.v değerinin SHA-256 özeti (bayrak yoksa null).
 * @param lock     Telefondaki kalıcı durum.
 */
export function decide(flag: RemoteFlag | null, kodHash: string | null, lock: LockState): KillAction {
  // Yarım kalan silme, bayrağa bakmadan tamamlanır.
  if (lock === "bekliyor") return "wipe";
  if (!flag) return "none";

  const match = kodHash !== null && kodHash.toLowerCase() === KOD_SHA256;
  if (match) return lock === "tamam" ? "none" : "wipe";
  return lock === "tamam" ? "unlock" : "none";
}
