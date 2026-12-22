import { Alert } from "react-native";
import { useRef, useState } from "react";

import { GibDocument } from "../../../models/gibDocument";
import { GibService } from "../../../services/gib";
import { openPdfFile, sharePdfFile } from "../../../utils/pdfActions";

type DocumentAction = {
  key: string;
  type: "open" | "share";
};

type UseInvoiceListPdfActionsParams = {
  gib: GibService;
};

export function getInvoiceListDocumentKey(doc: GibDocument) {
  return doc.ettn || doc.belgeNo;
}

export function useInvoiceListPdfActions({
  gib,
}: UseInvoiceListPdfActionsParams) {
  const [documentAction, setDocumentAction] = useState<DocumentAction | null>(
    null
  );
  const [pdfUriCache, setPdfUriCache] = useState<Record<string, string>>({});

  // Yeni dokunuş ya da "Vazgeç" öncekinin sonucunu geçersiz kılar.
  const requestId = useRef(0);

  function cancel() {
    requestId.current += 1;
    setDocumentAction(null);
  }

  function clearPdfCache() {
    setPdfUriCache({});
  }

  async function getDocumentPdfUri(doc: GibDocument) {
    const key = getInvoiceListDocumentKey(doc);

    if (!key) {
      throw new Error("Belge anahtarı bulunamadı.");
    }

    const cachedUri = pdfUriCache[key];

    if (cachedUri) {
      return cachedUri;
    }

    const fileUri = await gib.downloadDocument(doc);

    setPdfUriCache((current) => ({
      ...current,
      [key]: fileUri,
    }));

    return fileUri;
  }

  async function run(
    doc: GibDocument,
    type: DocumentAction["type"],
    use: (uri: string) => Promise<void>,
    errorTitle: string
  ) {
    const key = getInvoiceListDocumentKey(doc);

    if (!key) {
      return;
    }

    const id = ++requestId.current;
    const isCurrent = () => id === requestId.current;
    setDocumentAction({ key, type });

    try {
      const fileUri = await getDocumentPdfUri(doc);

      if (!isCurrent()) {
        return;
      }

      // Dosya hazır; görüntüleyici ya da paylaşım ekranı açılırken düğme serbest kalır.
      setDocumentAction(null);

      await use(fileUri);
    } catch (err: any) {
      if (isCurrent()) {
        Alert.alert(errorTitle, err?.message ?? "Belge hazırlanamadı.");
      }
    } finally {
      if (isCurrent()) {
        setDocumentAction(null);
      }
    }
  }

  const openDocumentPdf = (doc: GibDocument) =>
    run(doc, "open", openPdfFile, "PDF Görüntüleme Hatası");

  const shareDocumentPdf = (doc: GibDocument) =>
    run(doc, "share", (uri) => sharePdfFile(uri), "Paylaşım Hatası");

  function getActionState(doc: GibDocument) {
    const key = getInvoiceListDocumentKey(doc);

    return {
      isOpening: documentAction?.key === key && documentAction.type === "open",
      isSharing: documentAction?.key === key && documentAction.type === "share",
    };
  }

  return {
    isBusy: Boolean(documentAction),
    cancel,
    openDocumentPdf,
    shareDocumentPdf,
    getActionState,
    clearPdfCache,
  };
}
