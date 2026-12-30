import { GibDocument } from "../../../models/gibDocument";
import { buildInvoicePayload } from "../../../models/invoiceDraft";
import {
  mapGibInvoiceDetailToSavedBuyer,
  stripAutoNoteLines,
  toTrDecimal,
} from "../../../modules/buyers/gibInvoiceMapper";
import { unsupportedParts } from "../../../modules/buyers/repeatTemplate";
import { DraftLineForm, InvoiceDraftFormSnapshot } from "../types";
import { buildInvoiceDraftInput } from "./invoiceDraftBuilder";
import { createLine } from "./invoiceDraftCalculations";

/** Düzenlenmek üzere GİB'den okunmuş onaysız taslak. */
export type DraftEditTarget = {
  document: GibDocument;
  /** `EARSIV_PORTAL_FATURA_GETIR` yanıtı. */
  detail: Record<string, any>;
};

const text = (value: unknown) => String(value ?? "").trim();

/** Taslağın GİB'deki halini forma çevirir. */
export function formFromDetail(detail: Record<string, any>): InvoiceDraftFormSnapshot {
  const buyer = mapGibInvoiceDetailToSavedBuyer(detail);
  const lines: DraftLineForm[] = (buyer.lastInvoice?.lines ?? []).map((line) => ({
    ...createLine(),
    malHizmet: line.malHizmet,
    miktar: line.miktar,
    birim: line.birim || "C62",
    birimFiyat: line.birimFiyat,
    kdvOrani: line.kdvOrani,
    vergiCesidi: line.vergiCesidi || " ",
    iskontoArttm: line.iskontoArttm === "Artırım" ? "Artırım" : "İskonto",
    iskontoOrani: line.iskontoOrani || "0",
  }));

  return {
    buyerType: buyer.type === "person" ? "person" : "corporate",
    vknTckn: buyer.vknTckn,
    aliciUnvan: text(buyer.aliciUnvan),
    aliciAdi: text(buyer.aliciAdi),
    aliciSoyadi: text(buyer.aliciSoyadi),
    vergiDairesi: text(buyer.vergiDairesi),

    adres: text(buyer.adres),
    mahalleSemtIlce: text(buyer.mahalleSemtIlce),
    sehir: text(buyer.sehir),
    ulke: text(buyer.ulke),
    binaAdi: text(detail.binaAdi),
    binaNo: text(detail.binaNo),
    kapiNo: text(detail.kapiNo),
    kasabaKoy: text(detail.kasabaKoy),
    postaKodu: text(detail.postaKodu),

    faturaTipi: text(detail.faturaTipi) || "SATIS",
    paraBirimi: text(detail.paraBirimi) || "TRY",
    dovzTLkur: toTrDecimal(detail.dovzTLkur, "0"),

    siparisNumarasi: text(detail.siparisNumarasi),
    siparisTarihi: text(detail.siparisTarihi),
    irsaliyeNumarasi: text(detail.irsaliyeNumarasi),
    irsaliyeTarihi: text(detail.irsaliyeTarihi),

    tel: text(buyer.tel),
    eposta: text(buyer.eposta),
    websitesi: text(buyer.websitesi),

    note: stripAutoNoteLines(text(detail.not)),
    lines: lines.length > 0 ? lines : [createLine()],
  };
}

/** Uygulamanın göndermediği ama kaybolunca faturayı değiştirecek bir değer mi? */
function hasContent(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  const s = String(value).trim();
  return s !== "" && Number(s) !== 0;
}

function sameValue(a: unknown, b: unknown): boolean {
  const left = text(a);
  const right = text(b);
  if (left === right) return true;
  if (!hasContent(a) && !hasContent(b)) return true;
  return left !== "" && right !== "" && Math.abs(Number(left) - Number(right)) < 1e-6;
}

const BUYER_KEYS = ["vknTckn", "aliciUnvan", "aliciAdi", "aliciSoyadi"] as const;
const TOTAL_KEYS = ["matrah", "toplamIskonto", "odenecekTutar"] as const;

/**
 * Taslak hiç değiştirilmeden kaydedilseydi aynı fatura çıkar mıydı? Çıkmazsa
 * (tevkifat, döviz, ek vergi, özel matrah, elle yazılmış iskonto…) false; o taslak portaldan
 * düzenlenmeli, yoksa bilgi sessizce kaybolur.
 */
export function canEditDetail(detail: Record<string, any>): boolean {
  const rows: Record<string, any>[] = Array.isArray(detail.malHizmetTable) ? detail.malHizmetTable : [];
  if (rows.length === 0 || !text(detail.faturaUuid) || !text(detail.belgeNumarasi)) return false;
  if (hasContent(detail.iadeTable)) return false;
  if (unsupportedParts({ ...detail, lines: rows }).length > 0) return false;

  const payload: Record<string, any> = buildInvoicePayload(buildInvoiceDraftInput(formFromDetail(detail)));

  // Komisyon, tevkifat gibi formda olmayan tutarlar (metinler olduğu gibi geri gönderilir).
  const hiddenAmount = Object.entries(detail).some(
    ([key, value]) => !(key in payload) && typeof value === "number" && value !== 0
  );
  if (hiddenAmount) return false;

  if (![...BUYER_KEYS, ...TOTAL_KEYS].every((key) => sameValue(detail[key], payload[key]))) return false;

  return rows.every((row, i) => {
    const built = payload.malHizmetTable[i] as Record<string, unknown>;
    return Object.entries(row).every(([key, value]) =>
      key in built ? sameValue(value, built[key]) : !hasContent(value)
    );
  });
}
