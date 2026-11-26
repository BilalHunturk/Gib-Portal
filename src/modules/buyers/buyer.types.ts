export type SavedInvoiceLine = {
  malHizmet: string;
  miktar: string;
  birim: string;
  birimFiyat: string;
  kdvOrani: string;
  vergiCesidi?: string;
  iskontoArttm?: "İskonto" | "Artırım";
  iskontoOrani?: string;
  iskontoNedeni?: string;
};

export type SavedInvoiceTemplate = {
  lines: SavedInvoiceLine[];
  note?: string;
  faturaTipi?: string;
  paraBirimi?: string;
  dovzTLkur?: string;
};

export type SavedBuyer = {
  id: string;
  vknTckn: string;
  type: "corporate" | "person";
  displayName: string;
  aliciUnvan?: string;
  aliciAdi?: string;
  aliciSoyadi?: string;
  vergiDairesi?: string;
  adres?: string;
  mahalleSemtIlce?: string;
  sehir?: string;
  ulke?: string;
  tel?: string;
  eposta?: string;
  websitesi?: string;
  useCount: number;
  lastUsedAt: string;
  createdAt: string;
  updatedAt: string;
  lastInvoiceJson?: string | null;
  lastInvoice?: SavedInvoiceTemplate | null;
};
