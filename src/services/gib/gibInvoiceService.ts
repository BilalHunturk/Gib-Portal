import { createUuid } from "../../utils/uuid";
import { GibClient } from "./gibClient";
import {
  InvoiceDraftInput,
  buildInvoicePayload,
} from "../../models/invoiceDraft";

export type CreateInvoiceDraftResult = {
  success: boolean;
  /** Taslağa atanan ETTN. Belgeyi listede aramadan bulmak için kullanılır. */
  ettn: string;
  /** ETTN'nin uygulandığı, GİB'e gönderilen girdi. */
  input: InvoiceDraftInput;
  message: string;
  raw: any;
};

export class GibInvoiceService {
  constructor(private client: GibClient) {}

  async createInvoiceDraft(
    input: InvoiceDraftInput
  ): Promise<CreateInvoiceDraftResult> {
    // ETTN'yi biz üretiyoruz; böylece oluşan taslağı kesin olarak biliriz.
    const ettn = input.ettn || createUuid();
    const inputWithEttn: InvoiceDraftInput = { ...input, ettn };
    const payload = buildInvoicePayload(inputWithEttn);

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_FATURA_OLUSTUR",
      "RG_BASITFATURA",
      payload
    );

    const message = this.extractResultMessage(result);

    if (!this.isSuccessMessage(message)) {
      throw new Error(message || "Taslak fatura oluşturulamadı.");
    }

    return {
      success: true,
      ettn,
      input: inputWithEttn,
      message,
      raw: result,
    };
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