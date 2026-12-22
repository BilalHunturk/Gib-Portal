import {
  GibDocument,
  isCancelledOrDeletedStatus,
  isPendingDraftStatus,
} from "../../models/gibDocument";
import {
  InvoiceDraftInput,
  buildInvoicePayload,
  buildInvoiceUpdatePayload,
} from "../../models/invoiceDraft";
import { wait } from "../../utils/async";
import { trLower, trNormalize } from "../../utils/trText";
import { findNewDraft } from "./draftResolver";
import { GibClient } from "./gibClient";
import { GibConnectionError } from "./gibErrors";

export type CreateInvoiceDraftResult = {
  success: boolean;
  /**
   * GİB'in oluşturduğu taslak. Listede kesin olarak eşleştirilemezse null
   * (taslak yine de oluşmuştur; kullanıcı listeden açabilir).
   */
  document: GibDocument | null;
  input: InvoiceDraftInput;
  message: string;
  raw: any;
};

export type UpdateInvoiceDraftResult = {
  document: GibDocument;
  /** Kaydedilen hali GİB'den tekrar okunup tutarı doğrulandı mı? */
  verified: boolean;
  raw: any;
};

/** Belirli bir günün (GİB formatı: GG/AA/YYYY) belge listesini döndürür. */
export type DayDocumentLister = (gibDate: string) => Promise<GibDocument[]>;

const RESOLVE_ATTEMPTS = 4;
const RESOLVE_DELAY_MS = 1500;
/** GİB cevap vermediyse taslak listeye daha geç düşebilir. */
const UNCERTAIN_DELAY_MS = 5000;
/** Yavaş günlerde GİB'in cevabı beklenir; erken vazgeçmek belirsizlik doğurur. */
const CREATE_TIMEOUT_MS = 60_000;

/** Kimliği bilinmeyen alıcılarda ortak kullanılan numara; tek başına aynı kişi demek değildir. */
const ANONYMOUS_TCKN = "11111111111";

export type CreateDraftStage = "checking" | "sending" | "verifying";

export type CreateDraftOptions = {
  /** Kullanıcı aynı gün aynı alıcıya ikinci faturayı bilerek istedi. */
  allowDuplicate?: boolean;
  onStage?: (stage: CreateDraftStage) => void;
};

/** Aynı gün aynı alıcıya zaten fatura var; GİB'e hiçbir şey gönderilmedi. */
export class DuplicateInvoiceError extends Error {
  constructor(public readonly existing: GibDocument[]) {
    super("Bu alıcıya aynı tarihli bir fatura zaten var.");
    this.name = "DuplicateInvoiceError";
  }
}

/** Fatura GİB'e gönderildi ama oluşup oluşmadığı anlaşılamadı. */
export class DraftUncertainError extends Error {
  constructor() {
    super(
      "GİB cevap vermedi. Taslak oluşmuş olabilir.\n\nHemen yeniden kesmeyin: birkaç dakika sonra Faturalar listesini yenileyip bu alıcıya fatura oluşmuş mu bakın."
    );
    this.name = "DraftUncertainError";
  }
}

/** Listedeki belge bu faturanın alıcısına mı ait? */
export function isSameBuyer(doc: GibDocument, input: InvoiceDraftInput): boolean {
  const docId = String(doc.aliciVknTckn ?? "").replace(/\s+/g, "");
  const inputId = input.vknTckn.replace(/\s+/g, "");
  if (docId && inputId && docId !== inputId) return false;
  if (docId && docId === inputId && docId !== ANONYMOUS_TCKN) return true;
  const name = trNormalize(input.aliciUnvan) || trNormalize(`${input.aliciAdi} ${input.aliciSoyadi}`);
  return Boolean(name) && trNormalize(doc.alici) === name;
}

export class GibInvoiceService {
  /** Ekrandan çıkılıp yeniden girilse de ikinci gönderim başlamasın. */
  private creating = false;

  constructor(
    private client: GibClient,
    private listDayDocuments: DayDocumentLister,
    private delay: (ms: number) => Promise<void> = wait
  ) {}

  async createInvoiceDraft(
    input: InvoiceDraftInput,
    options: CreateDraftOptions = {}
  ): Promise<CreateInvoiceDraftResult> {
    if (this.creating) {
      throw new Error("Önceki fatura hâlâ GİB'e gönderiliyor. Bitmesini bekleyin.");
    }
    this.creating = true;
    try {
      return await this.sendNewDraft(input, options);
    } finally {
      this.creating = false;
    }
  }

  private async sendNewDraft(
    input: InvoiceDraftInput,
    { allowDuplicate = false, onStage }: CreateDraftOptions
  ): Promise<CreateInvoiceDraftResult> {
    onStage?.("checking");
    const before = await this.listDayDocuments(input.tarih).catch((error) => {
      if (error instanceof GibConnectionError) {
        // Henüz bir şey gönderilmedi: burada durmak çift fatura riskini baştan keser.
        throw new GibConnectionError(`Fatura gönderilmedi, taslak oluşmadı.\n\n${error.message}`);
      }
      // Liste başka bir nedenle okunamadıysa oluşturmayı engellemeyiz.
      return null;
    });

    const existing = (before ?? []).filter(
      (doc) => !isCancelledOrDeletedStatus(doc.onayDurumu) && isSameBuyer(doc, input)
    );
    if (existing.length > 0 && !allowDuplicate) {
      throw new DuplicateInvoiceError(existing);
    }

    // faturaUuid boş gider; ETTN'yi GİB atar (dolu gönderilirse reddediliyor).
    const payload = buildInvoicePayload(input);

    onStage?.("sending");
    let result: any = null;
    let answered = true;
    try {
      result = await this.client.dispatch("EARSIV_PORTAL_FATURA_OLUSTUR", "RG_BASITFATURA", payload, {
        timeoutMs: CREATE_TIMEOUT_MS,
      });
    } catch (error) {
      if (!(error instanceof GibConnectionError)) throw error;
      answered = false;
    }

    const message = answered ? this.extractResultMessage(result) : "";

    if (answered && !this.isSuccessMessage(message)) {
      throw new Error(message || "Taslak fatura oluşturulamadı.");
    }

    onStage?.("verifying");
    // Önceki liste yoksa bulunan belge eski bir fatura da olabilir; cevap gelmediyse güvenilmez.
    const resolved =
      answered || before
        ? await this.resolveCreatedDraft(input, before, answered ? RESOLVE_DELAY_MS : UNCERTAIN_DELAY_MS)
        : null;

    if (!answered && !resolved) {
      throw new DraftUncertainError();
    }

    // Liste satırlarında tutar gelmiyor; kendi hesapladığımız toplamı ekleyelim.
    const document =
      resolved && !resolved.tutar
        ? { ...resolved, tutar: payload.odenecekTutar.toFixed(2) }
        : resolved;

    return {
      success: true,
      document,
      input,
      message,
      raw: result,
    };
  }

  /**
   * Onaysız taslağı GİB'de yerinde günceller; ETTN, belge no ve tarih değişmez.
   * @param detail Taslağın `EARSIV_PORTAL_FATURA_GETIR` ile okunmuş hali.
   */
  async updateInvoiceDraft(
    input: InvoiceDraftInput,
    detail: Record<string, any>
  ): Promise<UpdateInvoiceDraftResult> {
    // İkisi de dolu değilse GİB güncellemek yerine yeni bir fatura açar.
    if (!detail.faturaUuid || !detail.belgeNumarasi || !detail.faturaTarihi) {
      throw new Error("Taslağın GİB bilgileri eksik geldi; değişiklik kaydedilmedi.");
    }

    const payload = buildInvoiceUpdatePayload(input, detail);
    const readRow = async () =>
      (await this.listDayDocuments(payload.faturaTarihi)).find((doc) => doc.ettn === payload.faturaUuid);

    // Form açıkken portaldan onaylanmış ya da silinmiş olabilir; durum okunamazsa da kaydetmeyiz.
    const current = await readRow();
    if (!current) {
      throw new Error("Bu taslak GİB'de bulunamadı; silinmiş olabilir. Değişiklik kaydedilmedi.");
    }
    if (!isPendingDraftStatus(current.onayDurumu)) {
      throw new Error("Bu fatura artık taslak değil, düzenlenemez. Değişiklik kaydedilmedi.");
    }

    const result = await this.client
      .dispatch("EARSIV_PORTAL_FATURA_OLUSTUR", "RG_BASITFATURA", payload, {
        timeoutMs: CREATE_TIMEOUT_MS,
      })
      .catch((error) => {
        if (!(error instanceof GibConnectionError)) throw error;
        throw new GibConnectionError(
          "GİB cevap vermedi; değişiklik kaydedilmiş olabilir. Yeniden kaydedebilirsiniz, ikinci bir fatura oluşmaz."
        );
      });

    const message = this.extractResultMessage(result);
    if (!this.isSuccessMessage(message)) {
      throw new Error(message || "Taslak güncellenemedi.");
    }

    const [row, saved] = await Promise.all([
      readRow().catch(() => undefined),
      this.client
        .dispatch("EARSIV_PORTAL_FATURA_GETIR", "RG_TASLAKLAR", { ettn: payload.faturaUuid })
        .then((r) => r?.data)
        .catch(() => null),
    ]);

    const buyerName = input.aliciUnvan || `${input.aliciAdi} ${input.aliciSoyadi}`.trim();
    return {
      document: {
        ...(row ?? { ...current, alici: buyerName, aliciVknTckn: input.vknTckn }),
        tutar: payload.odenecekTutar.toFixed(2),
      },
      verified:
        Boolean(row) && Math.abs(Number(saved?.odenecekTutar ?? NaN) - payload.odenecekTutar) < 0.005,
      raw: result,
    };
  }

  private async resolveCreatedDraft(
    input: InvoiceDraftInput,
    before: GibDocument[] | null,
    delayMs: number
  ): Promise<GibDocument | null> {
    for (let attempt = 1; attempt <= RESOLVE_ATTEMPTS; attempt += 1) {
      if (attempt > 1) {
        await this.delay(delayMs);
      }

      let after: GibDocument[];

      try {
        after = await this.listDayDocuments(input.tarih);
      } catch {
        continue;
      }

      const resolution = findNewDraft(before, after, input.vknTckn);

      if (resolution.status === "found") {
        return resolution.document;
      }

      if (resolution.status === "ambiguous") {
        // Aynı anda başka bir yerden de taslak oluşmuş; yanlış belgeyi seçmeyelim.
        return null;
      }
    }

    return null;
  }

  private extractResultMessage(result: any) {
    if (typeof result?.data === "string") {
      return result.data;
    }

    if (typeof result?.data?.message === "string") {
      return result.data.message;
    }

    if (typeof result?.message === "string") {
      return result.message;
    }

    return JSON.stringify(result?.data ?? result ?? "");
  }

  private isSuccessMessage(message: string) {
    const normalized = trLower(message);

    return (
      normalized.includes("başarı") ||
      normalized.includes("basari") ||
      normalized.includes("oluşturuldu") ||
      normalized.includes("olusturuldu")
    );
  }
}
