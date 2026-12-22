import { InvoiceDraftInput } from "../../models/invoiceDraft";
import { SavedBuyer, SavedInvoiceTemplate } from "./buyer.types";
import { toTrDecimal } from "./gibInvoiceMapper";
import { trNormalize } from "../../utils/trText";

export function buildTemplateFromInvoiceInput(
  input: InvoiceDraftInput
): SavedInvoiceTemplate | null {
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    return null;
  }

  return {
    lines: input.lines.map((line) => ({
      malHizmet: line.malHizmet || "",
      miktar: toTrDecimal(line.miktar, "1"),
      birim: line.birim || "C62",
      birimFiyat: toTrDecimal(line.birimFiyat, ""),
      kdvOrani: toTrDecimal(line.kdvOrani, "20"),
      vergiCesidi: line.vergiCesidi || "",
      iskontoArttm: line.iskontoArttm || "İskonto",
      iskontoOrani: toTrDecimal(line.iskontoOrani, "0"),
      iskontoNedeni: line.iskontoNedeni || "",
    })),
    note: input.not || "",
    faturaTipi: input.faturaTipi || "SATIS",
    paraBirimi: input.paraBirimi || "TRY",
    dovzTLkur: toTrDecimal(input.dovzTLkur, "0"),
  };
}

export function mapInvoiceInputToSavedBuyer(input: InvoiceDraftInput): SavedBuyer {
  const now = new Date().toISOString();
  const isCorporate = Boolean((input.aliciUnvan || "").trim());
  const displayName = isCorporate
    ? input.aliciUnvan
    : `${input.aliciAdi || ""} ${input.aliciSoyadi || ""}`.trim();
  const lastInvoice = buildTemplateFromInvoiceInput(input);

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
    lastInvoice,
    lastInvoiceJson: lastInvoice ? JSON.stringify(lastInvoice) : null,
  };
}

/** Aramada bakılan alanlar. */
export type BuyerNames = Pick<SavedBuyer, "vknTckn" | "displayName" | "aliciUnvan" | "aliciAdi" | "aliciSoyadi">;

export function matchesBuyerQuery(buyer: BuyerNames, query: string): boolean {
  const q = trNormalize(query);
  if (!q) return true;

  return [
    buyer.vknTckn,
    buyer.displayName,
    buyer.aliciUnvan,
    buyer.aliciAdi,
    buyer.aliciSoyadi,
    `${buyer.aliciAdi || ""} ${buyer.aliciSoyadi || ""}`,
  ].some((field) => trNormalize(field || "").includes(q));
}
