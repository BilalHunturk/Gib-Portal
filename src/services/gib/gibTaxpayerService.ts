import { GibClient } from "./gibClient";

export type TaxpayerInfo = {
  /** VKN sorgusunda dolar. */
  unvan: string;
  /** TCKN sorgusunda dolar. */
  adi: string;
  soyadi: string;
  vergiDairesi: string;
};

/** e-Arşivde TCKN'si bilinmeyen nihai tüketici; sorgulanmaz. */
const ANONYMOUS_TCKN = "11111111111";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Portal cevabını okur; işe yarar bilgi yoksa null döner. */
export function parseTaxpayer(result: any): TaxpayerInfo | null {
  const data = result?.data;
  if (!data || typeof data !== "object") {
    return null;
  }

  const info: TaxpayerInfo = {
    unvan: text(data.unvan),
    adi: text(data.adi),
    soyadi: text(data.soyadi),
    vergiDairesi: text(data.vergiDairesi),
  };

  return info.unvan || info.adi || info.soyadi ? info : null;
}

/**
 * Portalın fatura ekranındaki "VKN/TCKN yazınca bilgileri getir" özelliği.
 * Adres bu sorguyla gelmez. Sorgu yalnızca kolaylık içindir: hata olursa
 * null dönülür ve kullanıcı bilgileri elle girmeye devam eder.
 */
export class GibTaxpayerService {
  constructor(private client: GibClient) {}

  async lookup(vknTckn: string): Promise<TaxpayerInfo | null> {
    const number = vknTckn.replace(/\D/g, "");

    if ((number.length !== 10 && number.length !== 11) || number === ANONYMOUS_TCKN) {
      return null;
    }

    try {
      const result = await this.client.dispatch(
        "SICIL_VEYA_MERNISTEN_BILGILERI_GETIR",
        "RG_BASITFATURA",
        { vknTcknn: number }
      );
      return parseTaxpayer(result);
    } catch (error) {
      console.warn("[GİB] VKN/TCKN sorgusu başarısız:", error);
      return null;
    }
  }
}
