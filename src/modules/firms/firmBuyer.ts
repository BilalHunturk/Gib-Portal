import type { SavedBuyer, SavedInvoiceTemplate } from "../buyers/buyer.types";
import type { FirmRecord } from "./firm.types";

function parseTemplate(json: string | null): SavedInvoiceTemplate | null {
  try {
    const parsed = json ? (JSON.parse(json) as SavedInvoiceTemplate) : null;
    return parsed && Array.isArray(parsed.lines) ? parsed : null;
  } catch {
    return null;
  }
}

/** Faturada ad ve soyad ayrı alandadır; elle yazılan adda son kelime soyaddır. */
function splitName(ad: string): [string, string] {
  const words = ad.trim().split(/\s+/);
  return words.length > 1 ? [words.slice(0, -1).join(" "), words[words.length - 1]] : [ad.trim(), ""];
}

/** Firmayı fatura ve Ek-1 ekranlarının kullandığı alıcı kaydına çevirir. */
export function firmToBuyer({ firm, addresses }: FirmRecord): SavedBuyer {
  const corporate = firm.tur === "corporate";
  const fromInvoice = !firm.elleAlanlar.includes("ad") && firm.aliciAdi;
  const [adi, soyadi] = fromInvoice ? [firm.aliciAdi, firm.aliciSoyadi] : splitName(firm.ad);
  const address = addresses[0];
  return {
    id: firm.id,
    vknTckn: firm.vknTckn,
    type: firm.tur,
    displayName: firm.ad,
    aliciUnvan: corporate ? firm.ad : "",
    aliciAdi: corporate ? "" : adi,
    aliciSoyadi: corporate ? "" : soyadi,
    vergiDairesi: firm.vergiDairesi,
    adres: address?.adres ?? "",
    mahalleSemtIlce: address?.ilce ?? "",
    sehir: address?.sehir ?? "",
    ulke: "Türkiye",
    tel: firm.telefon,
    eposta: firm.eposta,
    websitesi: "",
    useCount: firm.faturaSayisi,
    lastUsedAt: firm.sonFatura,
    createdAt: firm.ilkFatura,
    updatedAt: firm.sonFatura,
    lastInvoiceJson: firm.sonFaturaJson,
    lastInvoice: parseTemplate(firm.sonFaturaJson),
  };
}
