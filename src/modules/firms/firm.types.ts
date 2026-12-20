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
  updatedAt: string;
};

export type FirmAddress = {
  id: string;
  firmId: string;
  adres: string;
  ilce: string;
  sehir: string;
  kaynak: "fatura" | "elle";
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
