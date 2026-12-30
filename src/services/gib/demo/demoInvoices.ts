import dayjs from "dayjs";

import { CANCEL_REQUESTED_STATUS, DELETED_STATUS } from "../../../models/gibDocument";
import { InvoiceDraftInput, buildInvoicePayload } from "../../../models/invoiceDraft";

/**
 * Deneme modundaki örnek alıcılar. Numaraların kontrol hanesi bilerek yanlıştır;
 * gerçek bir vergi numarasıyla çakışmaz.
 */
export const DEMO_BUYERS = [
  { vknTckn: "0000000101", aliciUnvan: "Örnek Lokanta Ltd. Şti.", vergiDairesi: "Örnek", adres: "Deneme Cad. No: 1", mahalleSemtIlce: "Merkez" },
  { vknTckn: "0000000205", aliciUnvan: "Örnek Fırın", vergiDairesi: "Örnek", adres: "Deneme Cad. No: 2", mahalleSemtIlce: "Merkez" },
  { vknTckn: "0000000303", aliciUnvan: "Örnek Otel A.Ş.", vergiDairesi: "Örnek", adres: "Sahil Yolu No: 3", mahalleSemtIlce: "Sahil Mah." },
  { vknTckn: "0000000404", aliciUnvan: "Örnek Depo ve Lojistik", vergiDairesi: "Örnek", adres: "Sanayi Sitesi No: 4", mahalleSemtIlce: "Sanayi Mah." },
] as const;

export type DemoStatus = "Onaylanmadı" | "Onaylandı" | typeof DELETED_STATUS | typeof CANCEL_REQUESTED_STATUS;

/** Kaç gün önce, hangi alıcıya, ne kesilmiş. */
const SEEDS: { daysAgo: number; buyer: number; status: DemoStatus; lines: [name: string, price: number][] }[] = [
  { daysAgo: 0, buyer: 0, status: "Onaylanmadı", lines: [["Genel haşere ilaçlaması", 1500]] },
  { daysAgo: 0, buyer: 1, status: "Onaylanmadı", lines: [["Kemirgen mücadelesi", 1200]] },
  { daysAgo: 2, buyer: 2, status: "Onaylandı", lines: [["Aylık ilaçlama hizmeti", 4000], ["Yem istasyonu", 850]] },
  { daysAgo: 5, buyer: 3, status: "Onaylandı", lines: [["Depo ilaçlaması", 6500]] },
  { daysAgo: 12, buyer: 0, status: "Onaylandı", lines: [["Genel haşere ilaçlaması", 1500]] },
  { daysAgo: 20, buyer: 1, status: DELETED_STATUS, lines: [["Kemirgen mücadelesi", 1200]] },
  { daysAgo: 32, buyer: 2, status: "Onaylandı", lines: [["Aylık ilaçlama hizmeti", 4000]] },
  { daysAgo: 40, buyer: 3, status: "Onaylandı", lines: [["Depo ilaçlaması", 6200]] },
];

export type DemoSeed = { payload: ReturnType<typeof buildInvoicePayload>; status: DemoStatus };

/** Eskiden yeniye örnek faturalar; tarihler bugüne göredir ki bu ayın listesi boş kalmasın. */
export function demoSeeds(today: Date): DemoSeed[] {
  return [...SEEDS].reverse().map(({ daysAgo, buyer, status, lines }) => {
    const input: InvoiceDraftInput = {
      ...DEMO_BUYERS[buyer],
      aliciAdi: "",
      aliciSoyadi: "",
      sehir: "Örnek Şehir",
      ulke: "Türkiye",
      tarih: dayjs(today).subtract(daysAgo, "day").format("DD/MM/YYYY"),
      saat: "10:00:00",
      lines: lines.map(([malHizmet, birimFiyat]) => ({ malHizmet, miktar: 1, birimFiyat, kdvOrani: 20 })),
    };
    return { payload: buildInvoicePayload(input), status };
  });
}
