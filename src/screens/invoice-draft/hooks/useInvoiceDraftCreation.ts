import { useState } from "react";
import { Alert } from "react-native";

import { GibDocument } from "../../../models/gibDocument";
import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { GibService } from "../../../services/gib";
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
};

type UseInvoiceDraftCreationResult = {
  loading: boolean;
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
}: UseInvoiceDraftCreationParams): UseInvoiceDraftCreationResult {
  const [loading, setLoading] = useState(false);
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

  async function executeCreateDraft(draftInput: InvoiceDraftInput) {
    try {
      setLoading(true);
      setResultText("");
      setCreatedDocument(null);
      setCreatedMessage("");

      const result = await gib.createInvoiceDraft(draftInput);
      const input = result.input;

      setResultText(JSON.stringify(result.raw, null, 2));
      setCreatedDraftInput(input);
      setCreatedDocument(result.document);

      setCreatedMessage(
        result.document
          ? "Fatura taslağı oluşturuldu. PDF görüntüleyebilir, paylaşabilir veya SMS ile onaylayabilirsiniz."
          : "Fatura taslağı oluşturuldu ancak belge otomatik eşleştirilemedi. Faturalar ekranından açabilirsiniz."
      );

      Alert.alert("Başarılı", "Fatura taslağı oluşturuldu.");

      // Alıcıyı ve son fatura kalemlerini yerel hafızaya kaydet; başarı akışını bekletme/bozma.
      upsertBuyerFromInvoiceInput(input).catch((e) =>
        console.warn("buyer upsert failed", e)
      );
    } catch (err: any) {
      const message = err?.message ?? "Fatura taslağı oluşturulamadı.";
      setResultText(message);
      Alert.alert("Hata", message);
    } finally {
      setLoading(false);
    }
  }

  async function executeUpdateDraft(draftInput: InvoiceDraftInput, target: DraftEditTarget) {
    try {
      setLoading(true);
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

      upsertBuyerFromInvoiceInput(draftInput).catch((e) => console.warn("buyer upsert failed", e));
    } catch (err: any) {
      const message = err?.message ?? "Taslak güncellenemedi.";
      setResultText(message);
      Alert.alert("Hata", message);
    } finally {
      setLoading(false);
    }
  }

  return {
    loading,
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
