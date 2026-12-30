import dayjs from "dayjs";
import { Alert } from "react-native";

import type { GibService } from "../../services/gib";

/**
 * Deneme modunda firma aktarımının yerine geçer: örnek faturalardaki firmaları
 * gösterir ama kaydetmez. Kaydedilse gerçek firmalara karışır, taranan haftalar
 * da bitmiş sayılıp gerçek aktarımda atlanırdı.
 */
export async function showDemoFirms(gib: GibService): Promise<void> {
  const today = dayjs();
  const { documents } = await gib.getIssuedDocumentsInRange(today.subtract(60, "day").toDate(), today.toDate());
  const names = [...new Set(documents.map((doc) => doc.alici))];
  Alert.alert(
    "Deneme modu",
    `Örnek faturalarda ${names.length} firma bulundu:\n${names.map((name) => `• ${name}`).join("\n")}\n\nGerçek girişte bunlar Firmalar listesine eklenir. Denemede kayıtlarınıza dokunulmaz.`
  );
}
