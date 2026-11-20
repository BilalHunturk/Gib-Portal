import type { InvoiceDraftInput } from "../../models/invoiceDraft";
import type { SavedBuyer } from "../buyers/buyer.types";

/** Formdaki müşteri; faturadaki alıcıyla aynı kayıt (buyers tablosu). */
export type CustomerDraft = {
  vknTckn: string;
  /** Kurumsal (VKN) müşteride dolu. */
  unvan: string;
  /** Şahıs (TCKN) müşteride dolu. */
  adi: string;
  soyadi: string;
  vergiDairesi: string;
  adres: string;
  mahalleSemtIlce: string;
  sehir: string;
};

export function emptyCustomer(): CustomerDraft {
  return { vknTckn: "", unvan: "", adi: "", soyadi: "", vergiDairesi: "", adres: "", mahalleSemtIlce: "", sehir: "" };
}

export function isCorporateNumber(vknTckn: string): boolean {
  return vknTckn.length !== 11;
}

export function customerFromBuyer(b: SavedBuyer): CustomerDraft {
  return {
    vknTckn: b.vknTckn ?? "",
    unvan: b.type === "corporate" ? b.aliciUnvan ?? "" : "",
    adi: b.type === "person" ? b.aliciAdi ?? "" : "",
    soyadi: b.type === "person" ? b.aliciSoyadi ?? "" : "",
    vergiDairesi: b.vergiDairesi ?? "",
    adres: b.adres ?? "",
    mahalleSemtIlce: b.mahalleSemtIlce ?? "",
    sehir: b.sehir ?? "",
  };
}

export function customerDisplayName(c: CustomerDraft): string {
  return c.unvan.trim() || [c.adi.trim(), c.soyadi.trim()].filter(Boolean).join(" ");
}

export function customerAddress(c: CustomerDraft): string {
  return [c.adres, c.mahalleSemtIlce, c.sehir].map((part) => part.trim()).filter(Boolean).join(", ");
}

/** Müşteriyi alıcı olarak kaydetmek için (upsertBuyerFromInvoiceInput). */
export function customerToInvoiceInput(c: CustomerDraft): InvoiceDraftInput {
  const corporate = Boolean(c.unvan.trim());
  return {
    vknTckn: c.vknTckn,
    aliciUnvan: corporate ? c.unvan.trim() : "",
    aliciAdi: corporate ? "" : c.adi.trim(),
    aliciSoyadi: corporate ? "" : c.soyadi.trim(),
    vergiDairesi: c.vergiDairesi.trim(),
    adres: c.adres.trim(),
    mahalleSemtIlce: c.mahalleSemtIlce.trim(),
    sehir: c.sehir.trim(),
    ulke: "Türkiye",
    tarih: "",
    saat: "",
    lines: [],
  };
}
