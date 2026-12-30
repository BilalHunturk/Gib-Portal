import { isBankInfoLine } from "../../models/bankInfo";
import type { SavedBuyer, SavedInvoiceLine, SavedInvoiceTemplate } from "./buyer.types";
import { trLower } from "../../utils/trText";

function str(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

/**
 * GİB ve kayıtlı faturalar sayıları noktalı ondalıkla verir (1234.5, 0.125).
 * Formdaki alanlar Türkçe yazımla okunur; "0.125" binlik ayırıcı sanılıp 125
 * olmasın diye ondalık nokta virgüle çevrilir.
 */
export function toTrDecimal(value: unknown, fallback: string): string {
  if (value === null || value === undefined || value === "") return fallback;
  const text = String(value).trim();
  return /^-?\d+\.\d+$/.test(text) ? text.replace(".", ",") : text;
}

const numStr = toTrDecimal;

/**
 * Uygulamanın nota kendisi eklediği satırları ayıklar: tutarın yazıyla
 * gösterimi ("Yalnız;...") ve banka bilgileri (IBAN / Hesap Sahibi / Banka).
 * Yeni faturada bunlar güncel haliyle yeniden yazılacağı için kopyalanmaz.
 */
export function stripAutoNoteLines(note: string): string {
  return note
    .split(/\r?\n/)
    .filter((line) => !/^yalnız\s*;/.test(trLower(line.trim())))
    .filter((line) => !isBankInfoLine(line))
    .join("\n")
    .trim();
}

/** Satırdaki ek vergi: seçili kod ya da "V9015Orani" gibi sıfırdan farklı bir alan (0015 KDV'nin kendisidir). */
function otherTaxCode(row: Record<string, unknown> | null | undefined): string {
  const selected = str(row?.vergiCesidi);
  if (selected && selected !== "0") return selected;
  const hidden = Object.entries(row ?? {}).find(([key, value]) => /^V(?!0015)\d{4}/.test(key) && Number(value) > 0);
  return hidden ? hidden[0].slice(1, 5) : "";
}

/**
 * GİB `EARSIV_PORTAL_FATURA_GETIR` yanıtını kayıtlı alıcı + fatura kalemi
 * şablonuna dönüştürür. Böylece geçmiş bir fatura tek dokunuşla kopyalanıp
 * güncellenerek yeni fatura olarak kesilebilir.
 */
export function mapGibInvoiceDetailToSavedBuyer(
  detail: Record<string, any>
): SavedBuyer {
  const now = new Date().toISOString();
  const vknTckn = str(detail.vknTckn).replace(/\D/g, "");
  const aliciUnvan = str(detail.aliciUnvan);
  const aliciAdi = str(detail.aliciAdi);
  const aliciSoyadi = str(detail.aliciSoyadi);
  const isCorporate = Boolean(aliciUnvan) || vknTckn.length === 10;

  const displayName = isCorporate
    ? aliciUnvan || `${aliciAdi} ${aliciSoyadi}`.trim() || vknTckn
    : `${aliciAdi} ${aliciSoyadi}`.trim() || aliciUnvan || vknTckn;

  const rawLines: any[] = Array.isArray(detail.malHizmetTable)
    ? detail.malHizmetTable
    : [];

  const lines: SavedInvoiceLine[] = rawLines.map((row) => ({
    malHizmet: str(row?.malHizmet),
    miktar: numStr(row?.miktar, "1"),
    birim: str(row?.birim) || "C62",
    birimFiyat: numStr(row?.birimFiyat, ""),
    kdvOrani: numStr(row?.kdvOrani, "20"),
    vergiCesidi: otherTaxCode(row),
    iskontoArttm: row?.iskontoArttm === "Artırım" ? "Artırım" : "İskonto",
    iskontoOrani: numStr(row?.iskontoOrani, "0"),
    iskontoNedeni: str(row?.iskontoNedeni),
  }));

  const template: SavedInvoiceTemplate | null =
    lines.length > 0
      ? {
          lines,
          note: stripAutoNoteLines(str(detail.not)),
          faturaTipi: str(detail.faturaTipi) || "SATIS",
          paraBirimi: str(detail.paraBirimi) || "TRY",
          dovzTLkur: numStr(detail.dovzTLkur, "0"),
        }
      : null;

  return {
    id: `gib-${vknTckn || Date.now()}`,
    vknTckn,
    type: isCorporate ? "corporate" : "person",
    displayName,
    aliciUnvan: isCorporate ? aliciUnvan || displayName : "",
    aliciAdi: isCorporate ? "" : aliciAdi,
    aliciSoyadi: isCorporate ? "" : aliciSoyadi,
    vergiDairesi: str(detail.vergiDairesi),
    adres: str(detail.bulvarcaddesokak || detail.adres),
    mahalleSemtIlce: str(detail.mahalleSemtIlce),
    sehir: str(detail.sehir),
    ulke: str(detail.ulke) || "Türkiye",
    tel: str(detail.tel),
    eposta: str(detail.eposta),
    websitesi: str(detail.websitesi),
    useCount: 1,
    lastUsedAt: now,
    createdAt: now,
    updatedAt: now,
    lastInvoice: template,
    lastInvoiceJson: template ? JSON.stringify(template) : null,
  };
}
