import {
  GibDocument,
  isApprovedStatus,
  isCancelledOrDeletedStatus,
} from "../../models/gibDocument";
import { GibClient } from "./gibClient";
import { GibApiError } from "./gibErrors";
import { toSignPayload } from "./gibSignService";
import { trLower } from "../../utils/trText";

export type CancelActionResult = {
  mode: "draft_deleted" | "cancellation_requested";
  message: string;
  raw: any;
};

function extractResponseText(result: any): string {
  if (typeof result?.data === "string") {
    return result.data.trim();
  }
  if (typeof result?.data?.message === "string") {
    return result.data.message.trim();
  }
  if (typeof result?.data?.msg === "string") {
    return result.data.msg.trim();
  }
  if (typeof result?.message === "string") {
    return result.message.trim();
  }
  return "";
}

/**
 * e-Arşiv Portal fatura silme (taslak) ve iptal talebi oluşturma (onaylı) servisi.
 *
 * - Onaylanmamış taslaklar: `EARSIV_PORTAL_FATURA_SIL` (RG_TASLAKLAR)
 *   f/fatura ve mlevent/fatura'da doğrulanan biçim: `{ silinecekler: [...], aciklama }`.
 * - Onaylanmış faturalar: `EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR` (RG_TASLAKLAR)
 *   mlevent/fatura'da doğrulanan biçim: `{ ettn, onayDurumu, belgeTuru, talepAciklama }`.
 *
 * Her iki işlem de geri alınamaz olduğundan oturum düştüğünde otomatik tekrarlanmaz.
 */
export class GibCancelService {
  constructor(private client: GibClient) {}

  /** Onaylanmamış taslak faturayı GİB portalından siler. */
  async deleteDraftInvoice(
    document: GibDocument,
    reason: string
  ): Promise<CancelActionResult> {
    if (!document.ettn) {
      throw new GibApiError("Belge ETTN bilgisi bulunamadı.");
    }
    if (isApprovedStatus(document.onayDurumu)) {
      throw new GibApiError(
        "Onaylanmış fatura doğrudan silinemez; iptal talebi oluşturmanız gerekir."
      );
    }
    if (isCancelledOrDeletedStatus(document.onayDurumu)) {
      throw new GibApiError("Bu belge zaten silinmiş veya iptal edilmiş.");
    }

    const cleanReason = reason.trim() || "Hatalı İşlem";

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_FATURA_SIL",
      "RG_TASLAKLAR",
      {
        silinecekler: [toSignPayload(document)],
        aciklama: cleanReason,
      },
      { retryOnSessionExpired: false }
    );

    const text = extractResponseText(result);
    const normalized = trLower(text);

    if (
      text &&
      !normalized.includes("silindi") &&
      !normalized.includes("başarı") &&
      !normalized.includes("basari") &&
      !/\b[1-9]\d*\b/.test(normalized)
    ) {
      throw new GibApiError(text, result);
    }

    return {
      mode: "draft_deleted",
      message: text || "Taslak fatura başarıyla silindi.",
      raw: result,
    };
  }

  /** Onaylanmış e-Arşiv faturası için GİB iptal talebi oluşturur. */
  async createCancellationRequest(
    document: GibDocument,
    explanation: string
  ): Promise<CancelActionResult> {
    if (!document.ettn) {
      throw new GibApiError("Belge ETTN bilgisi bulunamadı.");
    }
    if (!isApprovedStatus(document.onayDurumu)) {
      throw new GibApiError(
        "İptal talebi yalnızca onaylanmış faturalar için oluşturulabilir."
      );
    }

    const cleanExplanation = explanation.trim();
    if (!cleanExplanation) {
      throw new GibApiError("İptal talebi için açıklama girmelisiniz.");
    }

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR",
      "RG_TASLAKLAR",
      {
        ettn: document.ettn,
        onayDurumu: document.onayDurumu || "Onaylandı",
        belgeTuru: document.belgeTuru || "FATURA",
        talepAciklama: cleanExplanation,
      },
      { retryOnSessionExpired: false }
    );

    const text = extractResponseText(result);
    const normalized = trLower(text);

    // GİB başarısız durumlarda error alanı yerine data metninde hata döndürebiliyor.
    if (
      normalized.includes("hata") ||
      normalized.includes("bulunamadı") ||
      normalized.includes("yapılamaz") ||
      normalized.includes("süre") && normalized.includes("dol")
    ) {
      throw new GibApiError(text, result);
    }

    return {
      mode: "cancellation_requested",
      message: text || "İptal talebi GİB sistemine iletildi.",
      raw: result,
    };
  }
}
