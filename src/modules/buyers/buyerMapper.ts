import { InvoiceDraftInput } from "../../models/invoiceDraft";
import { SavedBuyer } from "./buyer.types";

export function mapInvoiceInputToSavedBuyer(input: InvoiceDraftInput): SavedBuyer {
  const now = new Date().toISOString();
  const isCorporate = Boolean((input.aliciUnvan || "").trim());
  const displayName = isCorporate
    ? input.aliciUnvan
    : `${input.aliciAdi || ""} ${input.aliciSoyadi || ""}`.trim();

  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    vknTckn: (input.vknTckn || "").trim(),
    type: isCorporate ? "corporate" : "person",
    displayName: displayName || (input.vknTckn || ""),
    aliciUnvan: input.aliciUnvan || "",
    aliciAdi: input.aliciAdi || "",
    aliciSoyadi: input.aliciSoyadi || "",
    vergiDairesi: input.vergiDairesi || "",
    adres: input.adres || "",
    mahalleSemtIlce: input.mahalleSemtIlce || "",
    sehir: input.sehir || "",
    ulke: input.ulke || "",
    tel: input.tel || "",
    eposta: input.eposta || "",
    websitesi: input.websitesi || "",
    useCount: 1,
    lastUsedAt: now,
    createdAt: now,
    updatedAt: now,
  } as SavedBuyer;
}
