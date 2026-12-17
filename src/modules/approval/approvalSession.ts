import { GibDocument } from "../../models/gibDocument";

/**
 * Gönderilmiş SMS kodunun bilgisi bileşen dışında tutulur: modal kapanıp
 * açıldığında, ekran yeniden çizildiğinde ya da uygulama arka plana gidip
 * döndüğünde kullanıcı aynı koda devam edebilir, yeniden SMS istemek zorunda
 * kalmaz. Süreler sayaçla değil gönderim anından hesaplanır; arka planda
 * duran zamanlayıcılar geri sayımı kaydırmaz.
 */

/** Yeni kod istemeden önce beklenecek süre. */
export const RESEND_COOLDOWN_MS = 60 * 1000;
/** GİB kodu ~3 dk geçerli; biraz pay bırakıp bu süreden sonra oturumu unuturuz. */
export const SESSION_TTL_MS = 5 * 60 * 1000;

export type ApprovalSession = {
  key: string;
  oid: string;
  maskedPhone: string;
  sentAt: number;
  /** Kullanıcının yazdığı (henüz onaylanmamış) kod; kapatıp açınca kaybolmasın. */
  code: string;
};

let current: ApprovalSession | null = null;

/** Aynı belge kümesi için aynı anahtarı üretir (sıra önemsiz). */
export function approvalKey(documents: GibDocument[]): string {
  return documents
    .map((doc) => doc.ettn)
    .sort()
    .join("|");
}

export function getApprovalSession(key: string, now = Date.now()): ApprovalSession | null {
  if (!current || current.key !== key) {
    return null;
  }
  if (now - current.sentAt > SESSION_TTL_MS) {
    current = null;
    return null;
  }
  return current;
}

export function saveApprovalSession(
  key: string,
  oid: string,
  maskedPhone: string,
  now = Date.now()
): ApprovalSession {
  current = { key, oid, maskedPhone, sentAt: now, code: "" };
  return current;
}

export function updateApprovalCode(key: string, code: string) {
  if (current && current.key === key) {
    current = { ...current, code };
  }
}

export function clearApprovalSession(key?: string) {
  if (!key || current?.key === key) {
    current = null;
  }
}

/** Yeni kod istenebilmesine kalan saniye (0 = şimdi istenebilir). */
export function resendSecondsLeft(session: ApprovalSession | null, now = Date.now()): number {
  if (!session) {
    return 0;
  }
  const left = RESEND_COOLDOWN_MS - (now - session.sentAt);
  return left > 0 ? Math.ceil(left / 1000) : 0;
}
