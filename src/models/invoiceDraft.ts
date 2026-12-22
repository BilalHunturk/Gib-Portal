import { amountToTurkishLiraText } from "../utils/amountText";
import { BankInfo, bankInfoLines } from "./bankInfo";
export type InvoiceDraftLineInput = {
  malHizmet: string;
  miktar: number;
  birimFiyat: number;
  kdvOrani: number;
  birim?: string;
  vergiCesidi?: string;
  iskontoArttm?: "İskonto" | "Artırım";
  iskontoOrani?: number;
  iskontoTutari?: number;
  iskontoNedeni?: string;
};

export type InvoiceDraftInput = {
  vknTckn: string;
  aliciUnvan: string;
  aliciAdi: string;
  aliciSoyadi: string;
  vergiDairesi: string;

  adres: string;
  mahalleSemtIlce: string;
  sehir: string;
  ulke: string;

  tarih: string;
  saat: string;
  not?: string;
  /** Notta tutar yazısının hemen altına eklenen banka bilgileri. */
  bankInfo?: BankInfo;

  binaAdi?: string;
  binaNo?: string;
  kapiNo?: string;
  kasabaKoy?: string;
  postaKodu?: string;

  paraBirimi?: string;
  dovzTLkur?: number;
  faturaTipi?: string;

  siparisNumarasi?: string;
  siparisTarihi?: string;

  irsaliyeNumarasi?: string;
  irsaliyeTarihi?: string;

  tel?: string;
  fax?: string;
  eposta?: string;
  websitesi?: string;

  lines: InvoiceDraftLineInput[];
};

export function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function safeNumber(value: number) {
  if (!Number.isFinite(value)) return 0;
  return round2(value);
}

export type CalculatedInvoiceLine = {
  malHizmet: string;
  miktar: number;
  birim: string;
  birimFiyat: number;
  fiyat: number;
  iskontoArttm: "İskonto" | "Artırım";
  iskontoOrani: number;
  iskontoTutari: number;
  iskontoNedeni: string;
  malHizmetTutari: number;
  kdvOrani: number;
  kdvTutari: number;
  vergininKdvTutari: number;
  ozelMatrahTutari: number;
  vergiCesidi: string;
};

export function calculateInvoiceLine(
  line: InvoiceDraftLineInput
): CalculatedInvoiceLine {
  const miktar = safeNumber(line.miktar || 0);
  const birimFiyat = safeNumber(line.birimFiyat || 0);
  const kdvOrani = safeNumber(line.kdvOrani || 0);

  const fiyat = safeNumber(miktar * birimFiyat);

  const iskontoOrani = safeNumber(line.iskontoOrani || 0);
  const calculatedIskontoTutari = safeNumber((fiyat * iskontoOrani) / 100);
  const iskontoTutari = safeNumber(
    line.iskontoTutari ?? calculatedIskontoTutari
  );

  const iskontoArttm = line.iskontoArttm || "İskonto";

  const malHizmetTutari =
    iskontoArttm === "Artırım"
      ? safeNumber(fiyat + iskontoTutari)
      : safeNumber(fiyat - iskontoTutari);

  const kdvTutari = safeNumber((malHizmetTutari * kdvOrani) / 100);

  return {
    malHizmet: line.malHizmet,
    miktar,
    birim: line.birim || "C62",
    birimFiyat,
    fiyat,

    iskontoArttm,
    iskontoOrani,
    iskontoTutari,
    iskontoNedeni: line.iskontoNedeni || "",

    malHizmetTutari,
    kdvOrani,
    kdvTutari,

    vergininKdvTutari: 0,
    ozelMatrahTutari: 0,
    vergiCesidi: line.vergiCesidi || " ",
  };
}

export function buildInvoicePayload(input: InvoiceDraftInput) {
  const malHizmetTable = input.lines.map(calculateInvoiceLine);

  const malhizmetToplamTutari = safeNumber(
    malHizmetTable.reduce((sum, item) => sum + item.fiyat, 0)
  );

  const matrah = safeNumber(
    malHizmetTable.reduce((sum, item) => sum + item.malHizmetTutari, 0)
  );

  const hesaplanankdv = safeNumber(
    malHizmetTable.reduce((sum, item) => sum + item.kdvTutari, 0)
  );

  const toplamIskonto = safeNumber(
    malHizmetTable.reduce(
      (sum, item) =>
        item.iskontoArttm === "İskonto" ? sum + item.iskontoTutari : sum,
      0
    )
  );
  const vergilerToplami = hesaplanankdv;
  const vergilerDahilToplamTutar = safeNumber(matrah + vergilerToplami);
  const odenecekTutar = vergilerDahilToplamTutar;
  const amountText = amountToTurkishLiraText(odenecekTutar);
  const userNote = input.not?.trim();

  // Sıra: tutar yazısı, banka bilgileri (IBAN, hesap sahibi, banka), kullanıcı notu.
  const finalNote = [amountText, ...bankInfoLines(input.bankInfo), userNote]
    .filter(Boolean)
    .join("\n");
  return {
    // GİB yeni taslakta dolu faturaUuid'yi reddediyor; ETTN'yi kendisi atar.
    faturaUuid: "",
    belgeNumarasi: "",
    faturaTarihi: input.tarih,
    saat: input.saat,
    paraBirimi: input.paraBirimi || "TRY",
    dovzTLkur: input.dovzTLkur ?? 0,
    faturaTipi: input.faturaTipi || "SATIS",
    hangiTip: "5000/30000",

    siparisNumarasi: input.siparisNumarasi || "",
    siparisTarihi: input.siparisTarihi || "",
    irsaliyeNumarasi: input.irsaliyeNumarasi || "",
    irsaliyeTarihi: input.irsaliyeTarihi || "",
    fisNo: "",
    fisTarihi: "",
    fisSaati: "",
    fisTipi: "",
    zRaporNo: "",
    okcSeriNo: "",

    vknTckn: input.vknTckn,
    aliciUnvan: input.aliciUnvan,
    aliciAdi: input.aliciAdi,
    aliciSoyadi: input.aliciSoyadi,

    bulvarcaddesokak: input.adres,
    binaAdi: input.binaAdi || "",
    binaNo: input.binaNo || "",
    kapiNo: input.kapiNo || "",
    kasabaKoy: input.kasabaKoy || "",
    mahalleSemtIlce: input.mahalleSemtIlce,
    sehir: input.sehir,
    postaKodu: input.postaKodu || "",
    ulke: input.ulke || "Türkiye",
    tel: input.tel || "",
    fax: input.fax || "",
    eposta: input.eposta || "",
    websitesi: input.websitesi || "",
    vergiDairesi: input.vergiDairesi,

    iadeTable: [],
    malHizmetTable,

    tip: "İskonto",
    matrah,
    malhizmetToplamTutari,
    malHizmetToplamTutari: malhizmetToplamTutari,
    toplamIskonto,
    hesaplanankdv,
    vergilerToplami,
    vergilerDahilToplamTutar,
    toplamMasraflar: 0,
    odenecekTutar,
    vergiCesidi: input.lines.find((line) => line.vergiCesidi && line.vergiCesidi !== " ")?.vergiCesidi || " ",

    not: finalNote,
  };
}

/** Formda olmayan ama taslakta dolu olabilen alanlar; güncellerken korunur. */
const KEPT_ON_UPDATE = ["fax", "fisNo", "fisTarihi", "fisSaati", "fisTipi", "zRaporNo", "okcSeriNo"] as const;

/**
 * Var olan taslağı güncelleyen gövde. GİB, `faturaUuid` ve `belgeNumarasi`
 * birlikte dolu gelince yeni belge açmaz, o taslağı değiştirir. Tarih ve saat
 * taslaktaki gibi kalır; formun göstermediği alanlar olduğu gibi geri gider.
 */
export function buildInvoiceUpdatePayload(input: InvoiceDraftInput, detail: Record<string, any>) {
  const payload = buildInvoicePayload(input);
  const kept = Object.fromEntries(
    KEPT_ON_UPDATE.filter((key) => detail[key]).map((key) => [key, detail[key]])
  );

  return {
    ...detail,
    ...payload,
    ...kept,
    faturaUuid: String(detail.faturaUuid),
    belgeNumarasi: String(detail.belgeNumarasi),
    faturaTarihi: detail.faturaTarihi || payload.faturaTarihi,
    saat: detail.saat || payload.saat,
  };
}

export function todayAsGibDate() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();

  return `${dd}/${mm}/${yyyy}`;
}

export function nowAsGibTime() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  return `${hh}:${mm}:${ss}`;
}
