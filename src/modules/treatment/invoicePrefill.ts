import type { SavedBuyer, SavedInvoiceLine, SavedInvoiceTemplate } from "../buyers/buyer.types";
import { trLower } from "../../utils/trText";
import { isForeignCurrency, unsupportedParts, unsupportedWarning } from "../buyers/repeatTemplate";
import { customerDisplayName } from "./customer";
import type { TreatmentForm } from "./treatment.types";

export type InvoicePrefill = {
  /** Formun müşterisi tanınmıyorsa null; alıcı fatura ekranında girilir. */
  buyer: SavedBuyer | null;
  line: SavedInvoiceLine;
  note: string;
  /** Firmanın son faturasında uygulamanın hesaplamadığı bir şey (tevkifat, döviz, ek vergi) varsa. */
  warning?: string;
};

/** Yeni ilaçlama faturasına örnek olabilecek tipler; iade ya da istisna faturasının fiyatı alınmaz. */
const USABLE_TYPES = ["SATIS", "TEVKIFAT"];

/** Son faturadaki ilaçlama kalemi. Hangisi olduğu belli değilse null: yanlış fiyat gelmesindense boş kalsın. */
function treatmentLine(last: SavedInvoiceTemplate | null | undefined): SavedInvoiceLine | null {
  if (!last?.lines?.length) return null;
  if (isForeignCurrency(last.paraBirimi) || !USABLE_TYPES.includes(last.faturaTipi || "SATIS")) return null;
  if (last.lines.length === 1) return last.lines[0];
  const named = last.lines.filter((line) => trLower(line.malHizmet ?? "").includes("ilaçlama"));
  return named.length === 1 ? named[0] : null;
}

/** Formdan fatura taslağı. Fiyat, miktar ve KDV firmanın kendi son faturasından gelir; bilinmiyorsa fiyat boştur. */
export function buildInvoicePrefill(form: TreatmentForm, buyer: SavedBuyer | null): InvoicePrefill {
  const last = treatmentLine(buyer?.lastInvoice);
  const warning = buyer?.lastInvoice ? unsupportedWarning(unsupportedParts(buyer.lastInvoice)) : "";
  return {
    buyer,
    line: {
      miktar: "1",
      birimFiyat: "",
      kdvOrani: "20",
      birim: "C62",
      ...last,
      ...(last?.vergiCesidi ? { vergiCesidi: "" } : {}),
      malHizmet: "İlaçlama hizmeti",
    },
    note: `İlaçlama formu no: ${form.formNo ?? ""}`.trim(),
    ...(warning ? { warning } : {}),
  };
}

/**
 * Faturanın alıcısı: formda saklanan müşteri (imza anındaki hali). Kayıtlı
 * bilgi sonradan değişmiş olabilir; yalnızca formdaki müşterinin vergi
 * numarası yoksa ona bakılır. Kayıt da yoksa numara fatura ekranında yazılır.
 */
export function buyerForInvoice(form: TreatmentForm, saved: SavedBuyer | null | undefined): SavedBuyer | null {
  const c = form.customer;
  if (!c || (!c.vknTckn && saved)) {
    return saved ?? null;
  }
  const name = customerDisplayName(c);
  if (!name) return null;
  const corporate = Boolean(c.unvan.trim());
  const now = new Date().toISOString();
  return {
    ...(saved ?? { id: c.vknTckn || form.id, useCount: 1, lastUsedAt: now, createdAt: now, updatedAt: now }),
    vknTckn: c.vknTckn,
    type: corporate ? "corporate" : "person",
    displayName: name,
    aliciUnvan: corporate ? c.unvan : "",
    aliciAdi: corporate ? "" : c.adi,
    aliciSoyadi: corporate ? "" : c.soyadi,
    vergiDairesi: c.vergiDairesi,
    adres: c.adres,
    mahalleSemtIlce: c.mahalleSemtIlce,
    sehir: c.sehir,
  };
}
