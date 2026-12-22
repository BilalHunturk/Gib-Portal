import type { EquipmentType, Siklik } from "../plan/plan.types";

/** Her teklifte aynı kalan metin; kullanıcı bir kez yazar. Listelerde her satır bir maddedir. */
export type OfferText = { giris: string; dahil: string; sartlar: string };

/** aylik: ücret × süre · tek: bir defalık uygulama */
export type OfferKind = "aylik" | "tek";

export type Offer = {
  id: string;
  /** İlk PDF'te verilir (TK-YYYY-NNNN). */
  no?: string;
  musteriAdi: string;
  yer: string;
  /** Tarihler YYYY-MM-DD. */
  tarih: string;
  gecerlilik: string;
  tur: OfferKind;
  zararlilar: string[];
  siklik: Siklik;
  /** Para ve sayı alanları kullanıcının yazdığı gibi tutulur. */
  sureAy: string;
  ucret: string;
  ekipman: Partial<Record<EquipmentType, number>>;
  /** Boşsa ekipman fiyata dahildir. */
  ekipmanUcreti: string;
  kdv: string;
  /** Teklif hazırlanırken geçerli olan sabit metin. */
  metin: OfferText;
  createdAt: string;
  updatedAt: string;
};
