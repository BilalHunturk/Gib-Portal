import { useState } from "react";
import { Alert } from "react-native";

import { GibDocument } from "../../../models/gibDocument";
import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { GibService } from "../../../services/gib";
import { upsertBuyerFromInvoiceInput } from "../../../modules/buyers/buyerRepository";

type UseInvoiceDraftCreationParams = {
  gib: GibService;
  validateForm: () => string;
  buildInput: () => InvoiceDraftInput;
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

    try {
      setLoading(true);
      setResultText("");
      setCreatedDocument(null);
      setCreatedMessage("");

      const result = await gib.createInvoiceDraft(buildInput());
      const input = result.input;

      setResultText(JSON.stringify(result.raw, null, 2));
      setCreatedDraftInput(input);
      setCreatedDocument(result.document);

      setCreatedMessage(
        result.document
          ? "Fatura taslağı oluşturuldu. PDF görüntüleyebilir veya paylaşabilirsiniz."
          : "Fatura taslağı oluşturuldu ancak belge otomatik eşleştirilemedi. Faturalar ekranından açabilirsiniz."
      );

      Alert.alert("Başarılı", "Fatura taslağı oluşturuldu.");

      // Alıcıyı yerel hafızaya kaydet; başarı akışını bekletme/bozma.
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
