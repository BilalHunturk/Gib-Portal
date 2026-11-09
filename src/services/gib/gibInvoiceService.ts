import { GibDocument } from "../../models/gibDocument";
import {
  InvoiceDraftInput,
  buildInvoicePayload,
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
