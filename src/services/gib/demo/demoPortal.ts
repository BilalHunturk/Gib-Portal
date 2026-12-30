import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

import { CANCEL_REQUESTED_STATUS, DELETED_STATUS } from "../../../models/gibDocument";
import { wait } from "../../../utils/async";
import { demoInvoiceHtml } from "./demoInvoiceHtml";
import { DEMO_BUYERS, DemoStatus, demoSeeds } from "./demoInvoices";

dayjs.extend(customParseFormat);

/** Deneme modunda SMS gelmez; onay ekranında bu kod gösterilir. */
export const DEMO_SMS_CODE = "123456";

/** Bekleme göstergeleri görünsün diye küçük bir gecikme. */
const ANSWER_DELAY_MS = 150;

type DemoInvoice = { ettn: string; detail: Record<string, any>; status: DemoStatus };

const day = (text: unknown) => dayjs(String(text), "DD/MM/YYYY", true);

/**
 * Telefonun belleğinde çalışan sahte GİB. Ağ isteğinin yerine geçer; aynı
 * komutlara aynı biçimde cevap verir, böylece ekranlar ve kurallar gerçek
 * koduyla çalışır. Hiçbir şey göndermez ve kaydetmez, kapatılınca silinir.
 */
export class DemoPortal {
  private invoices: DemoInvoice[] = [];
  private lastNo = 0;
  private readonly prefix: string;

  constructor(private readonly now: () => Date = () => new Date(), private readonly delayMs = ANSWER_DELAY_MS) {
    this.prefix = `deneme-${now().getTime().toString(36)}`;
    demoSeeds(now()).forEach(({ payload, status }) => this.add(payload, status));
  }

  /** `GibClient`'ın göndereceği form alanlarını alır, GİB'in döndüreceği cevabı verir. */
  async request(params: Record<string, unknown>): Promise<any> {
    await wait(this.delayMs);
    return this.answer(String(params.cmd ?? ""), JSON.parse(String(params.jp ?? "{}")));
  }

  documentHtml(ettn: string): string {
    const invoice = this.find(ettn);
    if (!invoice) throw new Error("Deneme faturası bulunamadı.");
    return demoInvoiceHtml(invoice.detail, invoice.status);
  }

  private answer(cmd: string, jp: Record<string, any>): any {
    switch (cmd) {
      case "EARSIV_PORTAL_TASLAKLARI_GETIR":
        return { data: this.list(jp.baslangic, jp.bitis) };
      case "EARSIV_PORTAL_FATURA_GETIR":
        return { data: this.find(jp.ettn)?.detail ?? null };
      case "EARSIV_PORTAL_FATURA_OLUSTUR":
        return this.save(jp);
      case "EARSIV_PORTAL_FATURA_SIL":
        return this.remove(jp.silinecekler ?? []);
      case "EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR":
        return this.requestCancel(jp.ettn);
      case "SICIL_VEYA_MERNISTEN_BILGILERI_GETIR": {
        const buyer = DEMO_BUYERS.find((b) => b.vknTckn === jp.vknTcknn);
        return { data: buyer ? { unvan: buyer.aliciUnvan, vergiDairesi: buyer.vergiDairesi } : {} };
      }
      case "EARSIV_PORTAL_TELEFONNO_SORGULA":
        return { data: { telefon: "0000000000" } };
      case "EARSIV_PORTAL_SMSSIFRE_GONDER":
        return { data: { oid: this.prefix } };
      case "0lhozfib5410mp":
        return this.sign(jp);
      default:
        return { error: "Bu işlem deneme modunda yok." };
    }
  }

  private find(ettn: unknown): DemoInvoice | undefined {
    return this.invoices.find((invoice) => invoice.ettn === ettn);
  }

  private add(payload: Record<string, any>, status: DemoStatus): void {
    this.lastNo += 1;
    const ettn = `${this.prefix}-${this.lastNo}`;
    const belgeNumarasi = `DENEME${String(this.lastNo).padStart(4, "0")}`;
    this.invoices.push({ ettn, status, detail: { ...payload, faturaUuid: ettn, belgeNumarasi } });
  }

  private list(from: unknown, to: unknown) {
    return this.invoices
      .filter(({ detail }) => {
        const date = day(detail.faturaTarihi);
        return !date.isBefore(day(from)) && !date.isAfter(day(to));
      })
      .map(({ ettn, detail, status }) => ({
        ettn,
        belgeNumarasi: detail.belgeNumarasi,
        belgeTarihi: day(detail.faturaTarihi).format("DD-MM-YYYY"),
        aliciVknTckn: detail.vknTckn,
        aliciUnvanAdSoyad: detail.aliciUnvan || `${detail.aliciAdi} ${detail.aliciSoyadi}`.trim(),
        belgeTuru: "FATURA",
        onayDurumu: status,
      }));
  }

  private save(payload: Record<string, any>) {
    if (payload.faturaUuid) {
      const invoice = this.find(payload.faturaUuid);
      if (invoice?.status !== "Onaylanmadı") return { error: "Deneme taslağı bulunamadı." };
      invoice.detail = payload;
    } else {
      this.add(payload, "Onaylanmadı");
    }
    return { data: "Deneme faturası başarıyla oluşturuldu." };
  }

  private remove(rows: { ettn?: string }[]) {
    const drafts = rows.map((row) => this.find(row.ettn)).filter((invoice) => invoice?.status === "Onaylanmadı");
    if (drafts.length === 0) return { error: "Deneme taslağı bulunamadı." };
    drafts.forEach((invoice) => (invoice!.status = DELETED_STATUS));
    return { data: "Deneme taslağı silindi." };
  }

  private requestCancel(ettn: unknown) {
    const invoice = this.find(ettn);
    if (invoice?.status !== "Onaylandı") return { error: "Onaylı deneme faturası bulunamadı." };
    invoice.status = CANCEL_REQUESTED_STATUS;
    return { data: "Deneme iptal talebi oluşturuldu." };
  }

  private sign(jp: Record<string, any>) {
    if (jp.SIFRE !== DEMO_SMS_CODE) {
      return { data: { sonuc: "0", msg: `Kod yanlış. Deneme kodu: ${DEMO_SMS_CODE}` } };
    }
    for (const row of jp.DATA ?? []) {
      const invoice = this.find(row.ettn);
      if (invoice?.status === "Onaylanmadı") invoice.status = "Onaylandı";
    }
    return { data: { sonuc: "1" } };
  }
}
