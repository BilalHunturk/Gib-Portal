import { useRef, useState } from "react";
import { Alert } from "react-native";

import { GibDocument } from "../../../models/gibDocument";
import { GibService } from "../../../services/gib";
import { DraftEditTarget, canEditDetail } from "../domain/draftEdit";

/** Taslağın güncel halini GİB'den okuyup düzenlemeye açar. */
export function useOpenDraftEdit(gib: GibService, onEdit?: (target: DraftEditTarget) => void) {
  const [openingEttn, setOpeningEttn] = useState<string | null>(null);
  // Yeni dokunuş ya da vazgeçme, öncekinin sonucunu geçersiz kılar.
  const requestId = useRef(0);

  function cancelOpen() {
    requestId.current += 1;
    setOpeningEttn(null);
  }

  async function openEdit(document: GibDocument) {
    if (!onEdit || !document.ettn || openingEttn === document.ettn) return;
    const id = ++requestId.current;
    const isCurrent = () => id === requestId.current;
    setOpeningEttn(document.ettn);
    try {
      const detail = await gib.getInvoiceDetails(document.ettn);
      if (!isCurrent()) return;
      if (!detail) {
        Alert.alert("Bilgi Alınamadı", "GİB'den bu taslağın bilgileri alınamadı.");
      } else if (!canEditDetail(detail)) {
        Alert.alert(
          "Portaldan Düzenleyin",
          "Bu taslakta uygulamanın desteklemediği bilgiler var (ör. tevkifat, döviz, ek vergi ya da özel iskonto). Kaybolmasınlar diye bu faturayı e-Arşiv Portal'dan düzenleyin."
        );
      } else {
        onEdit({ document, detail });
      }
    } catch (err: any) {
      if (isCurrent()) Alert.alert("Taslak Açılamadı", err?.message ?? "Taslak açılamadı.");
    } finally {
      if (isCurrent()) setOpeningEttn(null);
    }
  }

  return { openingEttn, openEdit, cancelOpen };
}
