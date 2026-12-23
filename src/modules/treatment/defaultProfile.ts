import { fold } from "../firms/firmRules";
import type { FirmProfile } from "./treatment.types";

/** Firma bilgisi henüz girilmemiş kurulum. */
export const EMPTY_PROFILE: FirmProfile = {
  firmaAdi: "",
  adres: "",
  mesulMudur: "",
  uygulayicilar: "",
  telefon: "",
  faks: "",
  web: "",
  izinTarihi: "",
  izinSayisi: "",
  ekipSorumlusu: "",
};

/**
 * 1.2.1'e kadar koda gömülü gelen firma. Yalnız o sürümlerden güncellenen
 * telefonda, bilgiler hiç kaydedilmemişse kullanılır (bkz. setup.ts).
 */
export const LEGACY_PROFILE: FirmProfile = {
  firmaAdi: "SAMSUN İLAÇLAMA ve DEZENFEKTE HİZMETLERİ",
  adres: "Saitbey Mh. Bağdat Cd. Bağdat Han No: 78/56 İlkadım/SAMSUN",
  mesulMudur: "Murat YAPICI",
  uygulayicilar: "Hande Nur ÖZTÜRK",
  telefon: "0541 856 61 53",
  faks: "",
  web: "www.samsunilaclama.com.tr",
  izinTarihi: "03.03.2023",
  izinSayisi: "123",
  ekipSorumlusu: "İsmail Hakkı ÖZTÜRK",
};

/**
 * Gömülü antet, logo ve marka işareti bu firmaya aittir; başka firmanın
 * belgesine basılmaz. Eski imzalı formlarda ayrı bir işaret olmadığından ada bakılır.
 */
export function isLegacyFirm(firm: Pick<FirmProfile, "firmaAdi">): boolean {
  return fold(firm.firmaAdi).startsWith("samsun ilaclama");
}
