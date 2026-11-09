import { GibDocument, isApprovedStatus } from "../../models/gibDocument";
import { GibClient, USE_TEST_ENV } from "./gibClient";
import { GibApiError } from "./gibErrors";

export type SmsCodeRequest = {
  /** GİB'in SMS işlemi için verdiği operasyon kimliği; doğrulamada geri gönderilir. */
  oid: string;
  /** Kullanıcıya gösterilecek maskeli numara, ör. "*** *** 45 67". */
  maskedPhone: string;
};

/** Toplu imzada GİB yavaş cevap verebiliyor. */
const SIGN_TIMEOUT_MS = 300_000;

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");

  if (digits.length < 4) {
    return "***";
  }

  const last4 = digits.slice(-4);
  return `*** *** ${last4.slice(0, 2)} ${last4.slice(2)}`;
}

/**
 * İmzalanacak belgenin GİB'e gönderilecek hali. Canlı portalda doğrulanmış
 * biçim (f/fatura) listeden gelen satırın tamamıdır; satır yoksa (ör. elle
 * oluşturulmuş referans) asgari `{belgeTuru, ettn}` gönderilir.
 */
export function toSignPayload(doc: GibDocument): Record<string, unknown> {
  const raw = doc.raw;

  if (raw && typeof raw === "object" && !Array.isArray(raw) && raw.ettn === doc.ettn) {
    return { ...raw };
  }

  return { belgeTuru: doc.belgeTuru || "FATURA", ettn: doc.ettn };
}

/**
 * e-Arşiv portalında taslak belgelerin SMS ile onaylanması (imzalanması).
 *
 * Akış: telefon sorgula -> SMS kodu gönder (oid döner) -> kod + oid + belgeler
 * ile imzala. İmza geri alınamaz; bu yüzden istek asla otomatik tekrarlanmaz.
 */
export class GibSignService {
  constructor(private client: GibClient) {}

  async getPhoneNumber(): Promise<string | null> {
    const result = await this.client.dispatch(
      "EARSIV_PORTAL_TELEFONNO_SORGULA",
      // f/fatura'nın canlı portalda doğruladığı sayfa adı.
      "RG_SMSONAY",
      {}
    );

    const phone = result?.data?.telefon;
    return typeof phone === "string" && phone.trim() ? phone.trim() : null;
  }

  async sendSmsCode(): Promise<SmsCodeRequest> {
    let phone: string | null;

    try {
      phone = await this.getPhoneNumber();
    } catch (error) {
      if (USE_TEST_ENV && error instanceof GibApiError) {
        // GİB test ortamındaki ortak hesaplarda SMS imzası yetkisi yok.
        throw new GibApiError(
          `${error.message}

Test ortamında SMS onayı desteklenmiyor olabilir; gerçek hesapla deneyin.`,
          error.raw
        );
      }
      throw error;
    }

    if (!phone) {
      throw new GibApiError(
        "e-Arşiv portalında kayıtlı cep telefonu bulunamadı. Numaranızı portaldaki Kullanıcı Bilgileri ekranından ekleyin."
      );
    }

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_SMSSIFRE_GONDER",
      "RG_SMSONAY",
      { CEPTEL: phone, KCEPTEL: false, TIP: "" }
    );

    // GİB oid'yi data içinde döndürür; üst seviye alan yedek olarak okunur.
    const oid = result?.data?.oid ?? result?.oid;

    if (typeof oid !== "string" || !oid) {
      throw new GibApiError("SMS kodu gönderilemedi. Lütfen tekrar deneyin.", result);
    }

    return { oid, maskedPhone: maskPhone(phone) };
  }

  /**
   * Kodu doğrular ve belgeleri imzalar. Başarısızsa hata fırlatır.
   * Sadece onaylanmamış (taslak) belgeler gönderilmelidir.
   */
  async signWithSmsCode(
    code: string,
    oid: string,
    documents: GibDocument[]
  ): Promise<void> {
    const cleanCode = code.replace(/\s+/g, "");

    if (!cleanCode) {
      throw new GibApiError("SMS kodunu giriniz.");
    }

    const toSign = documents.filter((doc) => doc.ettn && !isApprovedStatus(doc.onayDurumu));

    if (toSign.length === 0) {
      throw new GibApiError("Onaylanacak taslak belge bulunamadı.");
    }

    const result = await this.client.dispatch(
      "0lhozfib5410mp",
      "RG_SMSONAY",
      {
        DATA: toSign.map(toSignPayload),
        SIFRE: cleanCode,
        OID: oid,
        OPR: 1,
      },
      { timeoutMs: SIGN_TIMEOUT_MS, retryOnSessionExpired: false }
    );

    if (String(result?.data?.sonuc) !== "1") {
      const message =
        typeof result?.data?.msg === "string" && result.data.msg.trim()
          ? result.data.msg.trim()
          : "Onay başarısız. SMS kodunu kontrol edip tekrar deneyin.";

      throw new GibApiError(message, result);
    }
  }
}
