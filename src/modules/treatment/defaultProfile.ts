import type { FirmProfile } from "./treatment.types";

/** Firma bilgisi henüz girilmemiş kurulum. Uygulamada hazır gelen bir firma yoktur. */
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
