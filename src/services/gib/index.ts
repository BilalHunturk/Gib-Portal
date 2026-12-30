import { DemoPortal } from "./demo/demoPortal";
import { GibClient } from "./gibClient";
import { GibAuthService } from "./gibAuthService";
import { CancelActionResult, GibCancelService } from "./gibCancelService";
import { GibDocumentService } from "./gibDocumentService";
import { GibConnectionError } from "./gibErrors";
import { GibInvoiceService } from "./gibInvoiceService";
import { GibPdfService } from "./gibPdfService";
import { GibQrService } from "./gibQrService";
import { GibSignService, SmsCodeRequest } from "./gibSignService";
import { GibTaxpayerService, TaxpayerInfo } from "./gibTaxpayerService";

import { GibDocument, isApprovedStatus } from "../../models/gibDocument";
import {
  ChunkProgress,
  ChunkedQueryResult,
  DateChunk,
} from "./documentRange";
import {
  InvoiceDraftInput,
} from "../../models/invoiceDraft";
import {
  CreateDraftOptions,
  CreateInvoiceDraftResult,
  UpdateInvoiceDraftResult,
} from "./gibInvoiceService";

export class GibService {
  private client: GibClient;
  private authService: GibAuthService;
  private cancelService: GibCancelService;
  private documentService: GibDocumentService;
  private invoiceService: GibInvoiceService;
  private pdfService: GibPdfService;
  private qrService: GibQrService;
  private signService: GibSignService;
  private taxpayerService: GibTaxpayerService;

  constructor() {
    this.client = new GibClient();

    this.qrService = new GibQrService();
    this.pdfService = new GibPdfService(this.qrService);

    this.authService = new GibAuthService(this.client);
    this.documentService = new GibDocumentService(
      this.client,
      this.pdfService
    );
    this.cancelService = new GibCancelService(this.client, (document) => this.readDocument(document));
    this.invoiceService = new GibInvoiceService(this.client, (gibDate) =>
      this.documentService.getIssuedDocuments(gibDate, gibDate)
    );
    this.signService = new GibSignService(this.client);
    this.taxpayerService = new GibTaxpayerService(this.client);
  }

  /** VKN/TCKN ile unvan veya ad-soyad ve vergi dairesini getirir; bulunamazsa null. */
  lookupTaxpayer(vknTckn: string): Promise<TaxpayerInfo | null> {
    return this.taxpayerService.lookup(vknTckn);
  }

  get isLoggedIn(): boolean {
    return this.client.isLoggedIn();
  }

  /** Girişi yapılmış kullanıcı kodu; giriş yoksa ya da deneme modunda boş. */
  get username(): string {
    return this.isDemo ? "" : this.authService.username;
  }

  /** Deneme modu: örnek faturalarla çalışılır, GİB'e hiçbir istek gitmez. */
  get isDemo(): boolean {
    return this.client.demo !== null;
  }

  startDemo(): void {
    this.client.startDemo(new DemoPortal());
  }

  login(username: string, password: string): Promise<string> {
    return this.authService.login(username, password);
  }

  async logout(): Promise<void> {
    if (this.isDemo) {
      this.client.endDemo();
      return;
    }
    return this.authService.logout();
  }

  /** Oturum düşüp yeniden giriş de başarısız olduğunda çağrılır. */
  setSessionExpiredHandler(handler: (() => void) | null): void {
    this.client.setSessionExpiredHandler(handler);
  }

  getIssuedDocuments(
    startDate: string,
    endDate: string
  ): Promise<GibDocument[]> {
    return this.documentService.getIssuedDocuments(startDate, endDate);
  }

  getIssuedDocumentsInRange(
    start: Date,
    end: Date,
    onProgress?: (progress: ChunkProgress) => void
  ): Promise<ChunkedQueryResult> {
    return this.documentService.getIssuedDocumentsInRange(start, end, onProgress);
  }

  retryDocumentChunks(
    chunks: DateChunk[],
    onProgress?: (progress: ChunkProgress) => void
  ): Promise<ChunkedQueryResult> {
    return this.documentService.queryChunks(chunks, onProgress);
  }

  buildDownloadUrl(document: GibDocument): string {
    return this.documentService.buildDownloadUrl(document);
  }

  downloadDocument(document: GibDocument): Promise<string> {
    return this.documentService.downloadDocument(document);
  }

  /** GİB'deki bir faturanın tam detaylarını (alıcı, kalemler, not) getirir. */
  getInvoiceDetails(ettn: string): Promise<Record<string, any> | null> {
    return this.documentService.getInvoiceDetails(ettn);
  }

  /** Belgenin GİB listesindeki güncel hali; listede yoksa null. */
  private async readDocument(document: GibDocument): Promise<GibDocument | null> {
    const date = toGibQueryDate(document.tarih);
    if (!date) throw new Error("Belge tarihi okunamadı.");
    return this.documentService.findDocument(document.ettn, date);
  }

  /** Onaylanmamış taslak faturayı GİB'den siler. */
  deleteDraftInvoice(document: GibDocument, reason: string): Promise<CancelActionResult> {
    return this.cancelService.deleteDraftInvoice(document, reason);
  }

  /** Onaylanmış fatura için GİB iptal talebi oluşturur. */
  createCancellationRequest(
    document: GibDocument,
    explanation: string
  ): Promise<CancelActionResult> {
    return this.cancelService.createCancellationRequest(document, explanation);
  }

  createInvoiceDraft(
    input: InvoiceDraftInput,
    options?: CreateDraftOptions
  ): Promise<CreateInvoiceDraftResult> {
    return this.invoiceService.createInvoiceDraft(input, options);
  }

  /** Onaysız taslağı yerinde günceller (yeni belge açmaz). */
  updateInvoiceDraft(
    input: InvoiceDraftInput,
    detail: Record<string, any>
  ): Promise<UpdateInvoiceDraftResult> {
    return this.invoiceService.updateInvoiceDraft(input, detail);
  }

  /** Portalda kayıtlı numaraya onay kodu gönderir. */
  sendApprovalSms(): Promise<SmsCodeRequest> {
    return this.signService.sendSmsCode();
  }

  /**
   * SMS koduyla belgeleri onaylar (geri alınamaz). GİB "başarılı" dese bile
   * belgenin imzalanmadığı durumlar bildirildiği için durumu listeden tekrar
   * okuyup sonucu doğrularız.
   */
  async approveWithSmsCode(
    code: string,
    oid: string,
    documents: GibDocument[]
  ): Promise<ApprovalResult> {
    try {
      await this.signService.signWithSmsCode(code, oid, documents);
    } catch (error) {
      if (!(error instanceof GibConnectionError)) throw error;
      // Cevap gelmedi ama GİB onaylamış olabilir; kesinleşmişse kullanıcıya hata gösterilmez.
      const result = await this.verifyApproval(documents);
      if (result.outcome === "confirmed") return result;
      throw new GibConnectionError(
        "GİB cevap vermedi; onayın tamamlanıp tamamlanmadığı belli değil. Birkaç dakika sonra Faturalar listesini yenileyip durumuna bakın."
      );
    }
    return this.verifyApproval(documents);
  }

  private async verifyApproval(documents: GibDocument[]): Promise<ApprovalResult> {
    const dates = Array.from(
      new Set(documents.map((doc) => toGibQueryDate(doc.tarih)).filter(Boolean))
    ) as string[];

    const fresh = new Map<string, GibDocument>();

    for (const date of dates) {
      try {
        const docs = await this.documentService.getIssuedDocuments(date, date);
        docs.forEach((doc) => fresh.set(doc.ettn, doc));
      } catch {
        // Okunamayan günler "doğrulanamadı" sayılır.
      }
    }

    const readBack = documents.map((doc) => fresh.get(doc.ettn));

    if (readBack.some((doc) => doc && !isApprovedStatus(doc.onayDurumu))) {
      return {
        outcome: "not_applied",
        documents: documents.map((doc, i) => readBack[i] ?? doc),
      };
    }

    if (readBack.some((doc) => !doc)) {
      // GİB başarılı dedi ama okuyamadık: yerelde onaylı göster, kullanıcı listeyi yenilesin.
      return {
        outcome: "unverified",
        documents: documents.map(
          (doc, i) => readBack[i] ?? { ...doc, onayDurumu: "Onaylandı" }
        ),
      };
    }

    return { outcome: "confirmed", documents: readBack as GibDocument[] };
  }
}

export type ApprovalOutcome =
  /** GİB'den tekrar okundu, hepsi "Onaylandı". */
  | "confirmed"
  /** GİB başarılı dedi ama durum okunamadı. */
  | "unverified"
  /** GİB başarılı dedi ama en az bir belge hâlâ onaysız görünüyor. */
  | "not_applied";

export type ApprovalResult = {
  outcome: ApprovalOutcome;
  documents: GibDocument[];
};

/** Liste tarihlerini (GG-AA-YYYY, GG.AA.YYYY, YYYY-AA-GG...) GİB sorgu biçimine çevirir. */
export function toGibQueryDate(value: string): string | null {
  const text = String(value ?? "").trim();

  const dmy = text.match(/^(\d{2})[./-](\d{2})[./-](\d{4})/);
  if (dmy) {
    return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
  }

  const ymd = text.match(/^(\d{4})[./-](\d{2})[./-](\d{2})/);
  if (ymd) {
    return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }

  return null;
}

export { GibClient } from "./gibClient";
export { DEMO_SMS_CODE } from "./demo/demoPortal";
export { GibAuthService } from "./gibAuthService";
export { GibCancelService } from "./gibCancelService";
export type { CancelActionResult } from "./gibCancelService";
export { GibDocumentService } from "./gibDocumentService";
export { DraftUncertainError, DuplicateInvoiceError, GibInvoiceService } from "./gibInvoiceService";
export type { CreateDraftStage } from "./gibInvoiceService";
export { GibPdfService } from "./gibPdfService";
export { GibQrService } from "./gibQrService";
export { GibApiError, GibConnectionError, GibSessionExpiredError } from "./gibErrors";
export { GibSignService, maskPhone } from "./gibSignService";
export type { SmsCodeRequest } from "./gibSignService";
export * from "./documentRange";