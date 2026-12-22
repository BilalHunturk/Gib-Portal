import { useState } from "react";
import { Alert } from "react-native";

import { GibDocument } from "../../../models/gibDocument";
import { GibService } from "../../../services/gib";
import { DraftEditTarget, canEditDetail } from "../domain/draftEdit";

/** Taslağın güncel halini GİB'den okuyup düzenlemeye açar. */
export function useOpenDraftEdit(gib: GibService, onEdit?: (target: DraftEditTarget) => void) {
  const [openingEttn, setOpeningEttn] = useState<string | null>(null);

  async function openEdit(document: GibDocument) {
    if (!onEdit || !document.ettn || openingEttn) return;
    setOpeningEttn(document.ettn);
    try {
      const detail = await gib.getInvoiceDetails(document.ettn);
      if (!detail) {
        Alert.alert("Bilgi Alınamadı", "GİB'den bu taslağın bilgileri alınamadı.");
      } else if (!canEditDetail(detail)) {
        Alert.alert(
          "Portaldan Düzenleyin",
          "Bu taslakta uygulamanın desteklemediği bilgiler var (ör. ek vergi ya da özel iskonto). Kaybolmasınlar diye bu faturayı e-Arşiv Portal'dan düzenleyin."
        );
      } else {
        onEdit({ document, detail });
      }
    } catch (err: any) {
      Alert.alert("Hata", err?.message ?? "Taslak açılamadı.");
    } finally {
      setOpeningEttn(null);
    }
  }

  return { openingEttn, openEdit };
}
