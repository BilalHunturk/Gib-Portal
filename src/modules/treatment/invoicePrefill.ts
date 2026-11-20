import type { SavedBuyer } from "../buyers/buyer.types";
import type { TreatmentForm } from "./treatment.types";

export type InvoicePrefill = {
  buyer: SavedBuyer;
  line: { malHizmet: string; miktar: string; birimFiyat: string; kdvOrani: string; birim: string };
  note: string;
};

/**
 * Formdan fatura taslağı için başlangıç değerleri. KDV tevkifatı firmadan
 * öğrenilene kadar varsayılan %20 KDV, tevkifatsız.
 */
export function buildInvoicePrefill(form: TreatmentForm, buyer: SavedBuyer, lastPrice: string): InvoicePrefill {
  return {
    buyer,
    line: {
      malHizmet: "İlaçlama hizmeti",
      miktar: "1",
      birimFiyat: lastPrice,
      kdvOrani: "20",
      birim: "C62",
    },
    note: `İlaçlama formu no: ${form.formNo ?? ""}`.trim(),
  };
}
