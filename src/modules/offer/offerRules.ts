import { formatTrMoney, parseTrNumber } from "../../utils/money";
import type { FirmProfile } from "../treatment/treatment.types";
import { EQUIPMENT, PlacementPlan } from "../plan/plan.types";
import { toIsoDate } from "../plan/planDocument";
import { equipmentCounts, programOf, zoneViews } from "../plan/planRisk";
import type { Offer, OfferText } from "./offer.types";
import { trLower } from "../../utils/trText";

/** Teklifin kuralları; hepsi saf işlevdir. */

/**
 * Başlangıç metni taslaktır; firma kendi cümleleriyle değiştirir. Firmayı resmî bir
 * kurumla ilişkilendiren ya da onun adına güvence veren ifade konmaz.
 */
export const DEFAULT_OFFER_TEXT: OfferText = {
  giris:
    "İşletmenizin haşere ve kemirgenlere karşı korunması için hazırladığımız teklifimizi bilgilerinize sunarız. " +
    "Uygulamalarımız, işletmenizin çalışma düzenine göre planlanarak yapılır.",
  dahil: [
    "Yerinde keşif ve risk değerlendirmesi",
    "Kullanılan ilaçlar, sarf malzemeleri ve işçilik",
    "Her uygulamada imzalı işlem formu",
    "Uygulama sonrası bilgilendirme ve öneriler",
  ].join("\n"),
  sartlar: [
    "Ödeme, fatura tarihinden itibaren 7 gün içinde yapılır.",
    "Teklifte yazmayan zararlılar ve alanlar ayrıca fiyatlandırılır.",
    "Uygulama öncesi hazırlık ve güvenlik uyarılarına işletme uyar.",
  ].join("\n"),
};

const GECERLILIK_GUN = 30;

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toIsoDate(new Date(y, m - 1, d + days, 12));
}

export function createOffer(id: string, musteriAdi: string, yer: string, metin: OfferText, now: Date): Offer {
  const tarih = toIsoDate(now);
  return {
    id,
    musteriAdi: musteriAdi.trim(),
    yer: yer.trim(),
    tarih,
    gecerlilik: addDays(tarih, GECERLILIK_GUN),
    tur: "aylik",
    zararlilar: [],
    siklik: "aylik",
    sureAy: "12",
    ucret: "",
    ekipman: {},
    ekipmanUcreti: "",
    kdv: "20",
    metin,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

const sameName = (a: string, b: string) =>
  trLower(a.trim()) === trLower(b.trim());

/** Müşterinin en son güncellenen risk analizi (planlar yeniden eskiye sıralıdır). */
export const planFor = (plans: PlacementPlan[], musteriAdi: string) =>
  plans.find((p) => sameName(p.musteriAdi, musteriAdi));

/** Kapan/cihaz adetleri, zararlılar ve ziyaret sıklığı risk analizinden gelir. */
export function applyPlan(offer: Offer, plan: PlacementPlan): Offer {
  const { zones } = zoneViews(plan);
  const ekipman = Object.fromEntries(equipmentCounts(plan).filter((e) => e.adet > 0).map((e) => [e.type, e.adet]));
  const zararlilar = Array.from(new Set(zones.flatMap((z) => z.zararlilar)));
  return {
    ...offer,
    ekipman,
    zararlilar: zararlilar.length ? zararlilar : offer.zararlilar,
    siklik: programOf(zones) ?? offer.siklik,
  };
}

export const lines = (text: string): string[] => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

export const equipmentRows = (offer: Offer) =>
  EQUIPMENT.map((e) => ({ ...e, adet: offer.ekipman[e.type] ?? 0 })).filter((e) => e.adet > 0);

export const equipmentTotal = (offer: Offer) => equipmentRows(offer).reduce((sum, e) => sum + e.adet, 0);

const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export type PriceRow = { hizmet: string; miktar: string; birim: number; tutar: number };

export function priceOf(offer: Offer) {
  const ucret = round2(parseTrNumber(offer.ucret) ?? 0);
  const ay = parseTrNumber(offer.sureAy) ?? 0;
  const ekipmanUcreti = round2(parseTrNumber(offer.ekipmanUcreti) ?? 0);
  const adet = equipmentTotal(offer);

  const rows: PriceRow[] = [
    offer.tur === "aylik"
      ? { hizmet: "Periyodik ilaçlama ve kontrol", miktar: `${ay} ay`, birim: ucret, tutar: round2(ucret * ay) }
      : { hizmet: "İlaçlama uygulaması", miktar: "1 uygulama", birim: ucret, tutar: ucret },
  ];
  if (adet && ekipmanUcreti) {
    rows.push({ hizmet: `Ekipman kurulumu (${adet} adet, bir defalık)`, miktar: "1", birim: ekipmanUcreti, tutar: ekipmanUcreti });
  }
  const araToplam = round2(rows.reduce((sum, r) => sum + r.tutar, 0));
  const kdvOrani = parseTrNumber(offer.kdv) ?? 0;
  const kdv = round2((araToplam * kdvOrani) / 100);
  return { rows, araToplam, kdvOrani, kdv, toplam: round2(araToplam + kdv) };
}

/** PDF'ten önce tamamlanması gerekenler. */
export function offerErrors(offer: Offer): string[] {
  const errors: string[] = [];
  const ucret = parseTrNumber(offer.ucret);
  const ay = parseTrNumber(offer.sureAy);
  const kdv = parseTrNumber(offer.kdv);
  const ekipmanUcreti = offer.ekipmanUcreti.trim() ? parseTrNumber(offer.ekipmanUcreti) : 0;

  if (!offer.musteriAdi.trim()) errors.push("Müşteri adını yazın.");
  if (!offer.yer.trim()) errors.push("Uygulama yerini yazın.");
  if (!offer.zararlilar.length) errors.push("En az bir hedef zararlı seçin.");
  if (offer.tur === "aylik" && (ay === null || !Number.isInteger(ay) || ay < 1)) errors.push("Süreyi ay olarak yazın.");
  if (ucret === null || ucret <= 0) errors.push(offer.tur === "aylik" ? "Aylık ücreti yazın." : "Ücreti yazın.");
  if (ekipmanUcreti === null || ekipmanUcreti < 0) errors.push("Ekipman ücretini kontrol edin.");
  if (ekipmanUcreti && !equipmentTotal(offer)) errors.push("Ekipman ücreti var ama ekipman seçilmedi.");
  if (kdv === null || kdv < 0 || kdv > 100) errors.push("KDV oranını 0–100 arasında yazın.");
  if (offer.gecerlilik < offer.tarih) errors.push("Son geçerlilik tarihi teklif tarihinden önce olamaz.");
  return errors;
}

export const sameText = (a: OfferText, b: OfferText) =>
  a.giris === b.giris && a.dahil === b.dahil && a.sartlar === b.sartlar;

/** WhatsApp ya da maile yazılacak kısa metin. */
export function offerMessage(offer: Offer, firm: FirmProfile, formatDate: (iso: string) => string): string {
  const { toplam } = priceOf(offer);
  return [
    "Merhaba,",
    `${offer.musteriAdi} için hazırladığımız ${offer.no ? `${offer.no} numaralı ` : ""}ilaçlama teklifimiz ektedir.`,
    `Genel toplam: ${formatTrMoney(toplam)} TL (KDV dahil). Teklif ${formatDate(offer.gecerlilik)} tarihine kadar geçerlidir.`,
    [firm.firmaAdi, firm.telefon].filter(Boolean).join("\n"),
  ].join("\n\n");
}
