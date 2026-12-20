/** Kullanıcının elle değiştirebildiği, taramanın ezmediği alanlar. */
export type FirmField = "ad" | "telefon" | "eposta";

/** bekliyor: adres istenmedi · alinamadi: GİB ayrıntıyı vermedi */
export type DetailStatus = "bekliyor" | "tamam" | "alinamadi";

/** GİB faturalarından çıkarılan müşteri firma. Tarihler YYYY-AA-GG. */
export type Firm = {
  id: string;
  vknTckn: string;
  ad: string;
  tur: "corporate" | "person";
  /** Şahıs alıcıda faturadaki ad ve soyad. */
  aliciAdi: string;
  aliciSoyadi: string;
  vergiDairesi: string;
  telefon: string;
  eposta: string;
  ilkFatura: string;
  sonFatura: string;
  faturaSayisi: number;
  /** Son faturanın kalemleri (SavedInvoiceTemplate); "Fatura kes" bunu kullanır. */
  sonFaturaJson: string | null;
  elleAlanlar: FirmField[];
  ayrintiDurumu: DetailStatus;
  /** Ayrıntının istendiği fatura; daha yenisi gelince ayrıntı yenilenir. */
  ayrintiEttn: string | null;
};

export type FirmAddress = {
  id: string;
  firmId: string;
  adres: string;
  ilce: string;
  sehir: string;
  kaynak: "fatura" | "elle";
  /** Son faturadaki adres; yeni fatura ve form bununla dolar. */
  ana: boolean;
};

export type FirmInvoice = {
  ettn: string;
  belgeNo: string;
  firmId: string;
  ad: string;
  vknTckn: string;
  tarih: string;
  tutar: string;
  /** Onaylı ve iptal edilmemiş mi? Sayılar yalnız bunlardan hesaplanır. */
  sayilir: boolean;
};

export type FirmRecord = { firm: Firm; addresses: FirmAddress[] };

/** Uçlar dahil; start her zaman pazartesidir. */
export type ScanWeek = { start: string; end: string };
