import type { FirmProfile } from "./treatment.types";

/** Firmanın matbu formundaki bilgiler; ilk açılışta hazır gelir, değiştirilebilir. */
export const DEFAULT_PROFILE: FirmProfile = {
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
