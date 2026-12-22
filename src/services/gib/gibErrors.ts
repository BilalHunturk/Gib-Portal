import { trLower } from "../../utils/trText";
/** GİB'in iş kuralı/servis hatası döndürdüğü durumlar. */
export class GibApiError extends Error {
  constructor(message: string, public readonly raw?: unknown) {
    super(message);
    this.name = "GibApiError";
  }
}

/**
 * GİB'e ulaşılamadı ya da cevap zamanında gelmedi. İstek GİB'e varmış ve
 * işlenmiş olabilir; fatura oluşturma gibi işlemler bunu "olmadı" saymaz.
 */
export class GibConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GibConnectionError";
  }
}

/** Token yok, süresi dolmuş veya GİB oturumu sonlandırmış. */
export class GibSessionExpiredError extends GibApiError {
  constructor(message = "Oturum süresi doldu. Lütfen tekrar giriş yapın.", raw?: unknown) {
    super(message, raw);
    this.name = "GibSessionExpiredError";
  }
}

/**
 * GİB dispatch cevabındaki hata metnini çıkarır. Hata yoksa null döner.
 *
 * Gözlenen biçimler:
 *   { error: "1", messages: [{ type: "4", text: "..." }] }
 *   { error: "Hata metni" }
 */
export function extractGibErrorMessage(data: any): string | null {
  if (!data || data.error === undefined || data.error === null) {
    return null;
  }

  // GİB başarılı cevaplarda error: "0" (veya 0) gönderebiliyor; bu hata değil.
  const errorCode = String(data.error).trim();
  if (errorCode === "" || errorCode === "0") {
    return null;
  }

  const messages: unknown[] = Array.isArray(data.messages) ? data.messages : [];
  const texts = messages
    .map((m: any) => (typeof m === "string" ? m : m?.text))
    .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim());

  if (texts.length > 0) {
    return texts.join("\n");
  }

  if (typeof data.error === "string" && !/^\d+$/.test(data.error.trim())) {
    return data.error.trim();
  }

  if (typeof data.error === "object") {
    const text = data.error?.text ?? data.error?.message;
    if (typeof text === "string" && text.trim()) {
      return text.trim();
    }
  }

  return "GİB isteği başarısız oldu.";
}

const SESSION_EXPIRED_PATTERNS = [
  "oturum",
  "zaman aşımı",
  "zamanaşımı",
  "yeniden giriş",
  "tekrar giriş",
  "token",
];

export function isSessionExpiredMessage(message: string): boolean {
  const normalized = trLower(message);
  return SESSION_EXPIRED_PATTERNS.some((pattern) => normalized.includes(pattern));
}
