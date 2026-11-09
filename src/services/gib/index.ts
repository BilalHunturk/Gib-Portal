import { GibClient } from "./gibClient";
import { GibAuthService } from "./gibAuthService";
import { GibDocumentService } from "./gibDocumentService";
import { GibInvoiceService } from "./gibInvoiceService";
import { GibPdfService } from "./gibPdfService";
import { GibQrService } from "./gibQrService";

import { GibDocument } from "../../models/gibDocument";
import {
  ChunkProgress,
  ChunkedQueryResult,
  DateChunk,
} from "./documentRange";
import {
  InvoiceDraftInput,
} from "../../models/invoiceDraft";
import {
  CreateInvoiceDraftResult,
} from "./gibInvoiceService";

export class GibService {
  private client: GibClient;
  private authService: GibAuthService;
  private documentService: GibDocumentService;
  private invoiceService: GibInvoiceService;
  private pdfService: GibPdfService;
  private qrService: GibQrService;

  constructor() {
    this.client = new GibClient();

    this.qrService = new GibQrService();
    this.pdfService = new GibPdfService(this.qrService);

    this.authService = new GibAuthService(this.client);
    this.documentService = new GibDocumentService(
      this.client,
      this.pdfService
    );
    this.invoiceService = new GibInvoiceService(this.client, (gibDate) =>
      this.documentService.getIssuedDocuments(gibDate, gibDate)
    );
  }

  get isLoggedIn(): boolean {
    return this.client.isLoggedIn();
  }

  login(username: string, password: string): Promise<string> {
    return this.authService.login(username, password);
  }

  logout(): Promise<void> {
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

  createInvoiceDraft(
    input: InvoiceDraftInput
  ): Promise<CreateInvoiceDraftResult> {
    return this.invoiceService.createInvoiceDraft(input);
  }
}

export { GibClient } from "./gibClient";
export { GibAuthService } from "./gibAuthService";
export { GibDocumentService } from "./gibDocumentService";
export { GibInvoiceService } from "./gibInvoiceService";
export { GibPdfService } from "./gibPdfService";
export { GibQrService } from "./gibQrService";
export { GibApiError, GibSessionExpiredError } from "./gibErrors";
export * from "./documentRange";