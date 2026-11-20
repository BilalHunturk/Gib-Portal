import type { SavedBuyer } from "../buyers/buyer.types";
import { customerDisplayName } from "./customer";
import type { TreatmentForm } from "./treatment.types";

export type InvoicePrefill = {
  /** Formda VKN'li müşteri yoksa null; alıcı fatura ekranında girilir. */
  buyer: SavedBuyer | null;
  line: { malHizmet: string; miktar: string; birimFiyat: string; kdvOrani: string; birim: string };
  note: string;
};

/**
 * Formdan fatura taslağı için başlangıç değerleri. KDV tevkifatı firmadan
 * öğrenilene kadar varsayılan %20 KDV, tevkifatsız.
 */
export function buildInvoicePrefill(form: TreatmentForm, buyer: SavedBuyer | null, lastPrice: string): InvoicePrefill {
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

/**
 * Faturanın alıcısı: formda saklanan müşteri (imza anındaki hali). Ortak
 * "buyers" kaydı sonradan başka bir işle değişmiş olabilir; yalnızca formda
 * müşteri ayrıntısı yoksa ona düşülür.
 */
export function buyerForInvoice(form: TreatmentForm, saved: SavedBuyer | undefined): SavedBuyer | null {
  const c = form.customer;
  if (!c || !c.vknTckn) {
    return saved ?? null;
  }
  const corporate = Boolean(c.unvan.trim());
  const now = new Date().toISOString();
  return {
    ...(saved ?? { id: c.vknTckn, useCount: 1, lastUsedAt: now, createdAt: now, updatedAt: now }),
    vknTckn: c.vknTckn,
    type: corporate ? "corporate" : "person",
    displayName: customerDisplayName(c),
    aliciUnvan: corporate ? c.unvan : "",
    aliciAdi: corporate ? "" : c.adi,
    aliciSoyadi: corporate ? "" : c.soyadi,
    vergiDairesi: c.vergiDairesi,
    adres: c.adres,
    mahalleSemtIlce: c.mahalleSemtIlce,
    sehir: c.sehir,
  } as SavedBuyer;
}
