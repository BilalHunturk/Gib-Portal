import type { CustomerDraft } from "./customer";

/** Ek-1 formundaki uygulama şekli kutuları. */
export type UygulamaSekli = "pulvinizator" | "ulv" | "jel" | "diger";

/** "Mesken / İşyeri vb." alanı. */
export type YerTuru = "mesken" | "isyeri" | "diger";

/** draft: düzenlenebilir · signed: imzalı, değişmez · cancelled: yerine yenisi yazıldı. */
export type FormStatus = "draft" | "signed" | "cancelled";

/** Formun "İlaçlamayı yapana ait bilgiler" bölümü; bir kez girilir. */
export type FirmProfile = {
  firmaAdi: string;
  adres: string;
  mesulMudur: string;
  uygulayicilar: string;
  telefon: string;
  faks?: string;
  web?: string;
  /** GG.AA.YYYY */
  izinTarihi: string;
  izinSayisi: string;
  ekipSorumlusu: string;
  /** Belgelerin üstünde görünen firma logosu (data URL). */
  logoPng?: string;
  /** Kaşe görseli (data URL). */
  stampPng?: string;
  /** Ekip sorumlusunun kayıtlı imzası (data URL). */
  ekipSorumlusuImzaPng?: string;
};

/** İlaç kataloğundaki biyosidal ürün. */
export type Biocide = {
  id: string;
  ticariAd: string;
  ruhsatTarihi: string;
  ruhsatSayisi: string;
  aktifMadde: string;
  antidot: string;
  ambalajMiktari: string;
};

/** Forma kopyalanan ilaç; katalog sonradan değişse de imzalı form değişmez. */
export type FormBiocide = Omit<Biocide, "id"> & { biocideId: string };

export type TreatmentForm = {
  id: string;
  status: FormStatus;
  /** YYYY-NNNN; imza anında verilir. */
  formNo?: string;
  createdAt: string;
  updatedAt: string;

  buyerVknTckn: string;
  musteriAdi: string;
  uygulamaAdresi: string;
  /** Taslak ekranını yeniden kurmak için müşterinin ayrıntıları. */
  customer?: CustomerDraft;

  uygulayicilar: string;
  biocides: FormBiocide[];
  uygulamaSekilleri: UygulamaSekli[];
  digerSekilAciklama?: string;

  hedefZararli: string;
  /** Başlangıç tarihi (YYYY-MM-DD) */
  tarih: string;
  /** Bitiş tarihi (YYYY-MM-DD, isteğe bağlı; boşsa başlangıç tarihiyle aynı gün) */
  bitisTarihi?: string;
  /** HH:mm */
  baslangicSaati: string;
  bitisSaati: string;
  yerTuru: YerTuru;
  daireSayisi?: string;
  alanM2: string;
  oneriler: string;

  yetkiliAdi?: string;
  musteriImzaPng?: string;
  signedAt?: string;
  /** İmza anındaki firma bilgileri; profil sonradan değişse de form aynı kalır. */
  firmSnapshot?: FirmProfile;

  invoiceEttn?: string;
  invoiceBelgeNo?: string;
  /** Bağlı fatura için iptal talebi gönderildi; istenirse yeni fatura kesilebilir. */
  invoiceCancelling?: boolean;
  pdfPath?: string;

  /** Ajandadaki karttan açıldıysa o ziyaret; imzalanınca "yapıldı" olur. */
  visitId?: string;

  replacedById?: string;
  replacesId?: string;
};
