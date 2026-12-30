import * as FileSystem from "expo-file-system/legacy";
import { GibDocument, parseGibDocument } from "../../models/gibDocument";
import dayjs from "dayjs";

import {
  ChunkProgress,
  ChunkedQueryResult,
  DateChunk,
  MAX_RANGE_DAYS,
  countDaysInclusive,
  queryInChunks,
  splitDateRange,
} from "./documentRange";
import { GibClient } from "./gibClient";
import { GibSessionExpiredError } from "./gibErrors";
import { GibPdfService } from "./gibPdfService";
import { buildInvoiceFileName } from "../../utils/fileName";

export class GibDocumentService {
  constructor(
    private client: GibClient,
    private pdfService: GibPdfService
  ) {}

  async getIssuedDocuments(
    startDate: string,
    endDate: string
  ): Promise<GibDocument[]> {
    return (await this.queryDocuments(startDate, endDate)) ?? [];
  }

  /** Belgenin listedeki güncel hali; listede yoksa null. Liste okunamadıysa hata fırlatır. */
  async findDocument(ettn: string, date: string): Promise<GibDocument | null> {
    const documents = await this.queryDocuments(date, date);
    if (!documents) throw new Error("GİB belge listesi okunamadı.");
    return documents.find((doc) => doc.ettn === ettn) ?? null;
  }

  /** GİB liste yerine başka bir şey döndürdüyse null. */
  private async queryDocuments(
    startDate: string,
    endDate: string
  ): Promise<GibDocument[] | null> {
    const result = await this.client.dispatch(
      "EARSIV_PORTAL_TASLAKLARI_GETIR",
      "RG_TASLAKLAR",
      {
        baslangic: startDate,
        bitis: endDate,
        hangiTip: "5000/30000",
      }
    );

    if (!Array.isArray(result?.data)) return null;

    const documents = (result.data as any[])
      .map(parseGibDocument)
      .filter((doc: GibDocument) => Boolean(doc.ettn || doc.belgeNo));
    // Satır var ama hiçbiri belge değilse gelen şey liste değildir.
    return documents.length === 0 && result.data.length > 0 ? null : documents;
  }

  /**
   * GİB'in 7 günlük sorgu sınırını aşmak için aralığı haftalık parçalara
   * bölüp sırayla sorgular ve sonuçları birleştirir.
   */
  async getIssuedDocumentsInRange(
    start: Date,
    end: Date,
    onProgress?: (progress: ChunkProgress) => void
  ): Promise<ChunkedQueryResult> {
    if (dayjs(start).isAfter(dayjs(end), "day")) {
      throw new Error("Başlangıç tarihi bitiş tarihinden sonra olamaz.");
    }

    if (countDaysInclusive(start, end) > MAX_RANGE_DAYS) {
      throw new Error(
        `Tek seferde en fazla ${MAX_RANGE_DAYS} günlük aralık sorgulanabilir.`
      );
    }

    return this.queryChunks(splitDateRange(start, end), onProgress);
  }

  /** Daha önce başarısız olan parçaları yeniden sorgular. */
  async queryChunks(
    chunks: DateChunk[],
    onProgress?: (progress: ChunkProgress) => void
  ): Promise<ChunkedQueryResult> {
    return queryInChunks(
      chunks,
      (chunk) =>
        this.getIssuedDocuments(
          dayjs(chunk.start).format("DD/MM/YYYY"),
          dayjs(chunk.end).format("DD/MM/YYYY")
        ),
      {
        onProgress,
        shouldAbort: (error) => error instanceof GibSessionExpiredError,
      }
    );
  }

  buildDownloadUrl(document: GibDocument): string {
    if (!document.ettn) {
      throw new Error("Belge ETTN bilgisi bulunamadı.");
    }

    return this.client.buildDownloadUrl({
      ettn: document.ettn,
      onayDurumu: document.onayDurumu || "Onaylandı",
      belgeTip: document.belgeTuru || "FATURA",
    });
  }

  async downloadDocument(document: GibDocument): Promise<string> {
    if (this.client.demo) {
      return this.pdfService.printHtmlToPdf(
        this.client.demo.documentHtml(document.ettn),
        `DENEME_${buildInvoiceFileName(document)}`
      );
    }

    const downloadUrl = this.buildDownloadUrl(document);

    const nameBase = buildInvoiceFileName(document);
    const zipUri = `${FileSystem.cacheDirectory}${nameBase}.zip`;

    const result = await FileSystem.downloadAsync(downloadUrl, zipUri, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (result.status !== 200) {
      throw new Error(`Belge indirilemedi. HTTP ${result.status}`);
    }

    const pdfUri = await this.pdfService.convertGibZipToPdf(zipUri, nameBase);

    return pdfUri;
  }

  /**
   * GİB'deki bir faturanın tam içeriğini (alıcı, adres, kalemler, not) getirir.
   * Geçmiş bir faturayı kopyalayıp yeni fatura kesmek için kullanılır.
   */
  async getInvoiceDetails(ettn: string): Promise<Record<string, any> | null> {
    if (!ettn) {
      throw new Error("Belge ETTN bilgisi bulunamadı.");
    }

    const result = await this.client.dispatch(
      "EARSIV_PORTAL_FATURA_GETIR",
      "RG_TASLAKLAR",
      { ettn }
    );

    const data = result?.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }

    return data as Record<string, any>;
  }
}