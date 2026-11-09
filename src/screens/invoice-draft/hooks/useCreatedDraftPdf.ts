import { useEffect, useState } from "react";
import { Alert } from "react-native";

import { GibDocument } from "../../../models/gibDocument";
import { GibService } from "../../../services/gib";
import { withTimeout } from "../../../utils/async";
import { openPdfFile, sharePdfFile } from "../../../utils/pdfActions";

type PdfAction = "open" | "share";

type UseCreatedDraftPdfParams = {
  gib: GibService;
  loading: boolean;
  createdDocument: GibDocument | null;
};

export function useCreatedDraftPdf({
  gib,
  loading,
  createdDocument,
}: UseCreatedDraftPdfParams) {
  const [createdPdfUri, setCreatedPdfUri] = useState<string | null>(null);
  const [preparingPdf, setPreparingPdf] = useState(false);
  const [activePdfAction, setActivePdfAction] = useState<PdfAction | null>(null);

  useEffect(() => {
    setCreatedPdfUri(null);
    setPreparingPdf(false);
    setActivePdfAction(null);
    // Onaydan sonra imzalı sürüm indirilsin diye durum değişince de sıfırla.
  }, [createdDocument?.ettn, createdDocument?.onayDurumu]);

  const isPdfBusy = Boolean(activePdfAction) || preparingPdf;

  function resetPdfState() {
    setCreatedPdfUri(null);
    setPreparingPdf(false);
    setActivePdfAction(null);
  }

  async function getCreatedPdfUri() {
    if (createdPdfUri) {
      return createdPdfUri;
    }

    if (!createdDocument) {
      throw new Error(
        "Oluşturulan taslak belge listesinde kesin olarak eşleştirilemedi. Faturalar ekranından açabilirsiniz."
      );
    }

    setPreparingPdf(true);

    try {
      const uri = await withTimeout(
        gib.downloadDocument(createdDocument),
        45000,
        "PDF hazırlanırken zaman aşımı oluştu. Lütfen tekrar deneyin."
      );

      setCreatedPdfUri(uri);

      return uri;
    } finally {
      setPreparingPdf(false);
    }
  }

  async function openCreatedPdf() {
    if (activePdfAction || loading) {
      return;
    }

    try {
      setActivePdfAction("open");

      const uri = await getCreatedPdfUri();

      setActivePdfAction(null);

      await openPdfFile(uri);
    } catch (err: any) {
      Alert.alert(
        "PDF Görüntüleme Hatası",
        err?.message ?? "PDF görüntülenemedi."
      );
    } finally {
      setActivePdfAction(null);
      setPreparingPdf(false);
    }
  }

  async function shareCreatedPdf() {
    if (activePdfAction || loading) {
      return;
    }

    try {
      setActivePdfAction("share");

      const uri = await getCreatedPdfUri();

      setActivePdfAction(null);

      await sharePdfFile(uri);
    } catch (err: any) {
      Alert.alert(
        "Paylaşım Hatası",
        err?.message ?? "PDF paylaşılamadı."
      );
    } finally {
      setActivePdfAction(null);
      setPreparingPdf(false);
    }
  }

  return {
    activePdfAction,
    isPdfBusy,
    createdPdfUri,
    openCreatedPdf,
    shareCreatedPdf,
    resetPdfState,
  };
}
