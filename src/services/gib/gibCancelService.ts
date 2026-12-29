import {
  GibDocument,
  isApprovedStatus,
  isCancelRequestedStatus,
  isCancelledOrDeletedStatus,
} from "../../models/gibDocument";
import { GibClient } from "./gibClient";
import { readCancelReply, readDeleteReply } from "./cancelReply";
import { GibApiError, GibConnectionError } from "./gibErrors";
import { toSignPayload } from "./gibSignService";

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

/** Belgenin GİB listesindeki güncel hali; listede yoksa null. Okunamazsa hata fırlatır. */
export type DocumentReader = (document: GibDocument) => Promise<GibDocument | null>;

const CHECK_LIST = "Birkaç dakika sonra Faturalar listesini yenileyip durumuna bakın.";
const CHECK_PORTAL = "Yeniden göndermeden önce GİB e-Arşiv portalından iptal taleplerinize bakın.";

const quoted = (text: string) => (text ? `GİB'in cevabı: "${text}"\n\n` : "");

/**
 * e-Arşiv Portal fatura silme (taslak) ve iptal talebi oluşturma (onaylı) servisi.
 *
 * - Onaylanmamış taslaklar: `EARSIV_PORTAL_FATURA_SIL` (RG_TASLAKLAR)
 *   f/fatura ve mlevent/fatura'da doğrulanan biçim: `{ silinecekler: [...], aciklama }`.
 * - Onaylanmış faturalar: `EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR` (RG_TASLAKLAR)
 *   mlevent/fatura'da doğrulanan biçim: `{ ettn, onayDurumu, belgeTuru, talepAciklama }`.
 *
 * Her iki işlem de geri alınamaz olduğundan oturum düştüğünde otomatik tekrarlanmaz.
 * GİB'in cevap cümlesi tek başına kanıt sayılmaz; belgenin durumu listeden okunur.
 */
export class GibCancelService {
  constructor(
    private client: GibClient,
    private readDocument: DocumentReader
  ) {}

  /** Belgenin GİB'deki hali; okunamadıysa undefined. */
  private async readBack(document: GibDocument): Promise<GibDocument | null | undefined> {
    try {
      return await this.readDocument(document);
    } catch {
      return undefined;
    }
  }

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

    let result: any;
    let noAnswer = false;
    try {
      result = await this.client.dispatch(
        "EARSIV_PORTAL_FATURA_SIL",
        "RG_TASLAKLAR",
        {
          silinecekler: [toSignPayload(document)],
          aciklama: cleanReason,
        },
        { retryOnSessionExpired: false }
      );
    } catch (error) {
      // Cevap gelmedi ama GİB silmiş olabilir; listeden bakılır.
      if (!(error instanceof GibConnectionError)) throw error;
      noAnswer = true;
    }

    const text = extractResponseText(result);
    const verdict = readDeleteReply(text);
    if (verdict === "refused") {
      throw new GibApiError(text, result);
    }

    const current = await this.readBack(document);
    const gone = current === null || Boolean(current && isCancelledOrDeletedStatus(current.onayDurumu));

    // Listede duruyorsa GİB ne derse desin silinmemiştir; okunamadıysa cevabın açık olması gerekir.
    if (gone || (current === undefined && verdict === "accepted")) {
      return {
        mode: "draft_deleted",
        message: text || "Taslak fatura silindi.",
        raw: result,
      };
    }
    if (noAnswer) {
      throw new GibConnectionError(`GİB cevap vermedi; taslağın silinip silinmediği belli değil. ${CHECK_LIST}`);
    }
    throw new GibApiError(
      `${quoted(text)}${
        current ? "Taslak GİB listesinde hâlâ duruyor." : "Taslağın silinip silinmediği anlaşılamadı."
      } ${CHECK_LIST}`,
      result
    );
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

    let result: any;
    let noAnswer = false;
    try {
      result = await this.client.dispatch(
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
    } catch (error) {
      if (!(error instanceof GibConnectionError)) throw error;
      noAnswer = true;
    }

    const text = extractResponseText(result);
    const verdict = readCancelReply(text);
    if (verdict === "refused") {
      throw new GibApiError(text, result);
    }

    // Talep kabul edilse de liste faturayı "Onaylandı" gösterebiliyor; liste
    // yalnız cevap açık değilken, talebin geçtiğini görmek için okunur.
    // Daha önce talep varsa (ör. ilk denemenin cevabı gelmediyse) istenen zaten olmuştur.
    if (verdict !== "accepted" && verdict !== "already") {
      const current = await this.readBack(document);
      if (!current || !isCancelRequestedStatus(current.onayDurumu)) {
        if (noAnswer) {
          throw new GibConnectionError(`GİB cevap vermedi; iptal talebinin iletilip iletilmediği belli değil. ${CHECK_PORTAL}`);
        }
        throw new GibApiError(`${quoted(text)}İptal talebinin oluşup oluşmadığı anlaşılamadı. ${CHECK_PORTAL}`, result);
      }
    }

    return {
      mode: "cancellation_requested",
      message: text || "İptal talebi GİB sistemine iletildi.",
      raw: result,
    };
  }
}
