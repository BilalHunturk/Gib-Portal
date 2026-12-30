import { useState } from "react";
import { Alert } from "react-native";

import { GibDocument } from "../../../models/gibDocument";
import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import {
  CreateDraftStage,
  DraftUncertainError,
  DuplicateInvoiceError,
  GibService,
} from "../../../services/gib";
import { isApprovedStatus } from "../../../models/gibDocument";
import { upsertBuyerFromInvoiceInput } from "../../../modules/buyers/buyerRepository";
import { formatMoney } from "../domain/invoiceDraftCalculations";
import type { DraftEditTarget } from "../domain/draftEdit";
import type { DraftTotals } from "../types";

type UseInvoiceDraftCreationParams = {
  gib: GibService;
  validateForm: () => string;
  buildInput: () => InvoiceDraftInput;
  totals: DraftTotals;
  /** Doluysa yeni belge açılmaz, bu taslak güncellenir. */
  edit?: DraftEditTarget;
  /** Taslak oluşmuş olabilir ama belgesi bulunamadı; fatura listesi yenilenmeli. */
  onListOutdated?: () => void;
};

const STAGE_TEXT: Record<CreateDraftStage, string> = {
  checking: "Aynı fatura var mı bakılıyor…",
  sending: "Fatura GİB'e gönderiliyor…",
  verifying: "GİB'de oluştuğu kontrol ediliyor…",
};

type UseInvoiceDraftCreationResult = {
  loading: boolean;
  /** Gönderim sürerken gösterilecek adım. */
  stageText: string;
  resultText: string;
  createdDraftInput: InvoiceDraftInput | null;
  createdDocument: GibDocument | null;
  setCreatedDocument: (document: GibDocument | null) => void;
  createdMessage: string;
  isDraftReady: boolean;
  createDraft: () => Promise<void>;
  resetCreatedDraftState: () => void;
};

export function useInvoiceDraftCreation({
  gib,
  validateForm,
  buildInput,
  totals,
  edit,
  onListOutdated,
}: UseInvoiceDraftCreationParams): UseInvoiceDraftCreationResult {
  const [loading, setLoading] = useState(false);
  const [stageText, setStageText] = useState("");
  const [resultText, setResultText] = useState("");
  const [createdDocument, setCreatedDocument] = useState<GibDocument | null>(null);
  const [createdMessage, setCreatedMessage] = useState("");
  const [createdDraftInput, setCreatedDraftInput] =
    useState<InvoiceDraftInput | null>(null);

  const isDraftReady = Boolean(createdDraftInput);

  function resetCreatedDraftState() {
    setResultText("");
    setCreatedDraftInput(null);
    setCreatedDocument(null);
    setCreatedMessage("");
  }

  /** Alıcı ve son kalemler telefonda saklanır; başarı akışını bekletmez. Deneme faturası gerçek kayıtlara karışmaz. */
  function rememberBuyer(input: InvoiceDraftInput) {
    if (gib.isDemo) return;
    upsertBuyerFromInvoiceInput(input).catch((e) => console.warn("buyer upsert failed", e));
  }

  async function createDraft() {
    const validationError = validateForm();

    if (validationError) {
      Alert.alert("Eksik Bilgi", validationError);
      return;
    }

    const input = buildInput();
    const buyerName =
      input.aliciUnvan.trim() ||
      `${input.aliciAdi} ${input.aliciSoyadi}`.trim() ||
      input.vknTckn;

    if (edit) {
      Alert.alert(
        "Değişiklikleri Kaydet",
        `Fatura no: ${edit.document.belgeNo}\nAlıcı: ${buyerName}\nÖdenecek Tutar: ${formatMoney(totals.genelToplam)} TL\n\nTaslak GİB'de bu bilgilerle güncellensin mi?`,
        [
          { text: "Vazgeç", style: "cancel" },
          { text: "Kaydet", onPress: () => void executeUpdateDraft(input, edit) },
        ]
      );
      return;
    }

    Alert.alert(
      "Taslak Oluşturma Onayı",
      `Alıcı: ${buyerName}\nÖdenecek Tutar: ${formatMoney(totals.genelToplam)} TL\n\nTaslağı onaylayana kadar düzenleyebilirsiniz. Onaylanan fatura değiştirilemez.\n\nTaslak oluşturulsun mu?`,
      [
        { text: "Vazgeç ve Kontrol Et", style: "cancel" },
        {
          text: "Evet, Taslak Oluştur",
          onPress: () => {
            void executeCreateDraft(input);
          },
        },
      ]
    );
  }

  function confirmDuplicate(draftInput: InvoiceDraftInput, existing: GibDocument[]) {
    const list = existing
      .slice(0, 3)
      .map((doc) => `• ${doc.belgeNo || "Numarasız"} – ${isApprovedStatus(doc.onayDurumu) ? "Onaylı" : "Taslak"}`)
      .join("\n");
    Alert.alert(
      "Bu Alıcıya Fatura Zaten Var",
      `${draftInput.tarih} tarihli ${existing.length} fatura bulundu:\n${list}\n\nAynı işi ikinci kez kesiyor olabilirsiniz. Yeni fatura oluşturulmadı.`,
      [
        { text: "Vazgeç", style: "cancel" },
        { text: "Yine de Yeni Oluştur", style: "destructive", onPress: () => void executeCreateDraft(draftInput, true) },
      ]
    );
    // Kullanıcı var olan faturayı listede görebilsin.
    onListOutdated?.();
  }

  async function executeCreateDraft(draftInput: InvoiceDraftInput, allowDuplicate = false) {
    try {
      setLoading(true);
      setResultText("");
      setCreatedDocument(null);
      setCreatedMessage("");

      const result = await gib.createInvoiceDraft(draftInput, {
        allowDuplicate,
        onStage: (stage) => setStageText(STAGE_TEXT[stage]),
      });
      const input = result.input;

      setResultText(JSON.stringify(result.raw, null, 2));
      setCreatedDraftInput(input);
      setCreatedDocument(result.document);

      setCreatedMessage(
        result.document
          ? "Fatura taslağı oluşturuldu. PDF görüntüleyebilir, paylaşabilir veya SMS ile onaylayabilirsiniz."
          : "Fatura taslağı oluşturuldu ancak belge otomatik eşleştirilemedi. Faturalar ekranından açabilirsiniz."
      );

      if (!result.document) onListOutdated?.();

      Alert.alert("Başarılı", "Fatura taslağı oluşturuldu.");

      rememberBuyer(input);
    } catch (err: any) {
      if (err instanceof DuplicateInvoiceError) {
        confirmDuplicate(draftInput, err.existing);
        return;
      }
      const message = err?.message ?? "Fatura taslağı oluşturulamadı.";
      setResultText(message);
      const uncertain = err instanceof DraftUncertainError;
      if (uncertain) onListOutdated?.();
      Alert.alert(uncertain ? "Sonuç Belli Değil" : "Fatura Oluşturulamadı", message);
    } finally {
      setLoading(false);
      setStageText("");
    }
  }

  async function executeUpdateDraft(draftInput: InvoiceDraftInput, target: DraftEditTarget) {
    try {
      setLoading(true);
      setStageText("Değişiklikler GİB'e kaydediliyor…");
      setResultText("");

      const result = await gib.updateInvoiceDraft(draftInput, target.detail);

      setResultText(JSON.stringify(result.raw, null, 2));
      setCreatedDraftInput(draftInput);
      setCreatedDocument(result.document);

      const message = result.verified
        ? "Değişiklikler GİB'e kaydedildi. Fatura numarası ve tarihi aynı kaldı."
        : "GİB değişikliği kabul etti ancak son hali doğrulanamadı. Onaylamadan önce PDF'i kontrol edin.";
      setCreatedMessage(message);
      Alert.alert(result.verified ? "Başarılı" : "Kontrol Edin", message);

      rememberBuyer(draftInput);
    } catch (err: any) {
      const message = err?.message ?? "Taslak güncellenemedi.";
      setResultText(message);
      Alert.alert("Kaydedilemedi", message);
    } finally {
      setLoading(false);
      setStageText("");
    }
  }

  return {
    loading,
    stageText,
    resultText,
    createdDraftInput,
    createdDocument,
    setCreatedDocument,
    createdMessage,
    isDraftReady,
    createDraft,
    resetCreatedDraftState,
  };
}
