import type { SavedInvoiceTemplate } from "./buyer.types";

const text = (value: unknown) => String(value ?? "").trim();

/** GİB boş vergi çeşidini " " ya da "0" olarak da verebilir. */
const hasOtherTax = (code: unknown) => !["", "0"].includes(text(code));

/** Uygulamanın kesebildiği fatura tipi; başka bir tipse null. */
function knownType(value: unknown): "SATIS" | "IADE" | null {
  const type = text(value).toUpperCase().replace(/İ/g, "I").replace(/Ş/g, "S");
  if (type === "" || type === "SATIS") return "SATIS";
  return type === "IADE" ? "IADE" : null;
}

/**
 * Uygulama tevkifat, döviz ve ek vergi hesaplamaz. Önceki faturada bunlar varsa
 * yeni faturaya taşınmaz; kullanıcıya söylenir, sessizce düz satış faturası olmaz.
 */
export function unsupportedParts(invoice: {
  faturaTipi?: unknown;
  paraBirimi?: unknown;
  lines?: { vergiCesidi?: unknown }[];
}): string[] {
  const typeName = text(invoice.faturaTipi).toUpperCase().includes("TEVK") ? "tevkifat" : "özel fatura tipi";
  return [
    knownType(invoice.faturaTipi) ? "" : typeName,
    isForeignCurrency(invoice.paraBirimi) ? "döviz" : "",
    invoice.lines?.some((line) => hasOtherTax(line.vergiCesidi)) ? "ek vergi" : "",
  ].filter(Boolean);
}

export function isForeignCurrency(value: unknown): boolean {
  const code = text(value).toUpperCase();
  return code !== "" && code !== "TRY" && code !== "TL";
}

export function unsupportedWarning(parts: string[]): string {
  return parts.length
    ? `Bu müşterinin önceki faturasında ${parts.join(", ")} var. Uygulama bunu hesaplamaz ve yeni faturaya eklemez. Gerekiyorsa bu faturayı e-Arşiv Portal'dan kesin.`
    : "";
}

/** Önceki faturadan yeni faturaya taşınabilecek bilgiler. */
export function repeatableTemplate(template: SavedInvoiceTemplate): { template: SavedInvoiceTemplate; warning: string } {
  const foreign = isForeignCurrency(template.paraBirimi);
  return {
    template: {
      ...template,
      faturaTipi: knownType(template.faturaTipi) ?? "SATIS",
      paraBirimi: "TRY",
      dovzTLkur: "0",
      // Dövizli fiyat TL gibi okunmasın.
      lines: template.lines?.map((line) => ({ ...line, vergiCesidi: "", ...(foreign ? { birimFiyat: "" } : {}) })),
    },
    warning: unsupportedWarning(unsupportedParts(template)),
  };
}
