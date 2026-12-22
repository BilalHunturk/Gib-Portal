import { GibDocument, isPendingDraftStatus } from "../../models/gibDocument";
import {
  InvoiceDraftInput,
  buildInvoicePayload,
  buildInvoiceUpdatePayload,
} from "../../models/invoiceDraft";
import { wait } from "../../utils/async";
import { findNewDraft } from "./draftResolver";
import { GibClient } from "./gibClient";

export type CreateInvoiceDraftResult = {
  success: boolean;
  /**
   * GİB'in oluşturduğu taslak. Listede kesin olarak eşleştirilemezse null
   * (taslak yine de oluşmuştur; kullanıcı listeden açabilir).
   */
  document: GibDocument | null;
  input: InvoiceDraftInput;
  message: string;
  raw: any;
};

export type UpdateInvoiceDraftResult = {
  document: GibDocument;
  /** Kaydedilen hali GİB'den tekrar okunup tutarı doğrulandı mı? */
  verified: boolean;
  raw: any;
};

/** Belirli bir günün (GİB formatı: GG/AA/YYYY) belge listesini döndürür. */
export type DayDocumentLister = (gibDate: string) => Promise<GibDocument[]>;

const RESOLVE_ATTEMPTS = 4;
const RESOLVE_DELAY_MS = 1500;

export class GibInvoiceService {
  constructor(
    private client: GibClient,
    private listDayDocuments: DayDocumentLister,
    private delay: (ms: number) => Promise<void> = wait
  ) {}

  async createInvoiceDraft(
    input: InvoiceDraftInput
  ): Promise<CreateInvoiceDraftResult> {
    // Önceki liste alınamazsa oluşturmayı engellemeyiz; eşleştirme daha temkinli olur.
    const before = await this.listDayDocuments(input.tarih).catch(() => null);

    // faturaUuid boş gider; ETTN'yi GİB atar (dolu gönderilirse reddediliyor).
    const payload = buildInvoicePayload(input);

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_FATURA_OLUSTUR",
      "RG_BASITFATURA",
      payload
    );

    const message = this.extractResultMessage(result);

    if (!this.isSuccessMessage(message)) {
      throw new Error(message || "Taslak fatura oluşturulamadı.");
    }

    const resolved = await this.resolveCreatedDraft(input, before);
    // Liste satırlarında tutar gelmiyor; kendi hesapladığımız toplamı ekleyelim.
    const document =
      resolved && !resolved.tutar
        ? { ...resolved, tutar: payload.odenecekTutar.toFixed(2) }
        : resolved;

    return {
      success: true,
      document,
      input,
      message,
      raw: result,
    };
  }

  /**
   * Onaysız taslağı GİB'de yerinde günceller; ETTN, belge no ve tarih değişmez.
   * @param detail Taslağın `EARSIV_PORTAL_FATURA_GETIR` ile okunmuş hali.
   */
  async updateInvoiceDraft(
    input: InvoiceDraftInput,
    detail: Record<string, any>
  ): Promise<UpdateInvoiceDraftResult> {
    // İkisi de dolu değilse GİB güncellemek yerine yeni bir fatura açar.
    if (!detail.faturaUuid || !detail.belgeNumarasi || !detail.faturaTarihi) {
      throw new Error("Taslağın GİB bilgileri eksik geldi; değişiklik kaydedilmedi.");
    }

    const payload = buildInvoiceUpdatePayload(input, detail);
    const readRow = async () =>
      (await this.listDayDocuments(payload.faturaTarihi)).find((doc) => doc.ettn === payload.faturaUuid);

    // Form açıkken portaldan onaylanmış ya da silinmiş olabilir; durum okunamazsa da kaydetmeyiz.
    const current = await readRow();
    if (!current) {
      throw new Error("Bu taslak GİB'de bulunamadı; silinmiş olabilir. Değişiklik kaydedilmedi.");
    }
    if (!isPendingDraftStatus(current.onayDurumu)) {
      throw new Error("Bu fatura artık taslak değil, düzenlenemez. Değişiklik kaydedilmedi.");
    }

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_FATURA_OLUSTUR",
      "RG_BASITFATURA",
      payload
    );

    const message = this.extractResultMessage(result);
    if (!this.isSuccessMessage(message)) {
      throw new Error(message || "Taslak güncellenemedi.");
    }

    const [row, saved] = await Promise.all([
      readRow().catch(() => undefined),
      this.client
        .dispatch("EARSIV_PORTAL_FATURA_GETIR", "RG_TASLAKLAR", { ettn: payload.faturaUuid })
        .then((r) => r?.data)
        .catch(() => null),
    ]);

    const buyerName = input.aliciUnvan || `${input.aliciAdi} ${input.aliciSoyadi}`.trim();
    return {
      document: {
        ...(row ?? { ...current, alici: buyerName, aliciVknTckn: input.vknTckn }),
        tutar: payload.odenecekTutar.toFixed(2),
      },
      verified:
        Boolean(row) && Math.abs(Number(saved?.odenecekTutar ?? NaN) - payload.odenecekTutar) < 0.005,
      raw: result,
    };
  }

  private async resolveCreatedDraft(
    input: InvoiceDraftInput,
    before: GibDocument[] | null
  ): Promise<GibDocument | null> {
    for (let attempt = 1; attempt <= RESOLVE_ATTEMPTS; attempt += 1) {
      if (attempt > 1) {
        await this.delay(RESOLVE_DELAY_MS);
      }

      let after: GibDocument[];

      try {
        after = await this.listDayDocuments(input.tarih);
      } catch {
        continue;
      }

      const resolution = findNewDraft(before, after, input.vknTckn);

      if (resolution.status === "found") {
        return resolution.document;
      }

      if (resolution.status === "ambiguous") {
        // Aynı anda başka bir yerden de taslak oluşmuş; yanlış belgeyi seçmeyelim.
        return null;
      }
    }

    return null;
  }

  private extractResultMessage(result: any) {
    if (typeof result?.data === "string") {
      return result.data;
    }

    if (typeof result?.data?.message === "string") {
      return result.data.message;
    }

    if (typeof result?.message === "string") {
      return result.message;
    }

    return JSON.stringify(result?.data ?? result ?? "");
  }

  private isSuccessMessage(message: string) {
    const normalized = message.toLocaleLowerCase("tr-TR");

    return (
      normalized.includes("başarı") ||
      normalized.includes("basari") ||
      normalized.includes("oluşturuldu") ||
      normalized.includes("olusturuldu")
    );
  }
}
