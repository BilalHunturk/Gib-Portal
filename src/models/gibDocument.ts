export type GibDocument = {
  ettn: string;
  belgeNo: string;
  alici: string;
  aliciVknTckn: string;
  tarih: string;
  tutar: string;
  onayDurumu: string;
  belgeTuru: string;
  raw: any;
};

export function parseGibDocument(row: any): GibDocument {
  return {
    ettn: String(row?.ettn ?? row?.faturaUuid ?? row?.uuid ?? ""),
    belgeNo: String(row?.belgeNumarasi ?? row?.faturaNo ?? row?.belgeNo ?? ""),
    alici: String(row?.aliciUnvanAdSoyad ?? row?.alici ?? row?.unvan ?? ""),
    aliciVknTckn: String(row?.aliciVknTckn ?? row?.vknTckn ?? ""),
    tarih: String(row?.belgeTarihi ?? row?.faturaTarihi ?? row?.tarih ?? ""),
    tutar: String(row?.toplamTutar ?? row?.odenecekTutar ?? row?.tutar ?? ""),
    onayDurumu: String(row?.onayDurumu ?? row?.durum ?? ""),
    belgeTuru: String(row?.belgeTuru ?? row?.belgeTip ?? "FATURA"),
    raw: row,
  };
}

/** GİB onay durumu metni "Onaylandı" mı? ("Onaylanmadı" ile karıştırmadan.) */
export function isApprovedStatus(status: string): boolean {
  const normalized = String(status ?? "").toLocaleLowerCase("tr-TR");
  return normalized.includes("onaylandı") && !normalized.includes("onaylanmadı");
}

/** Belge silinmiş veya iptal edilmiş / iptal talebi oluşturulmuş mu? */
export function isCancelledOrDeletedStatus(status: string): boolean {
  const normalized = String(status ?? "").toLocaleLowerCase("tr-TR");
  return normalized.includes("iptal") || normalized.includes("silin");
}

/** Uygulamanın iptal/silme sonrası belgeye yazdığı durumlar. */
export const CANCEL_REQUESTED_STATUS = "İptal Talebi Oluşturuldu";
export const DELETED_STATUS = "Silinmiş";

/** Onaylı fatura için iptal talebi gönderildi mi (silinmiş taslaktan farklı)? */
export function isCancelRequestedStatus(status: string): boolean {
  return String(status ?? "").toLocaleLowerCase("tr-TR").includes("iptal");
}

/**
 * Bu telefondan iptal talebi gönderilmiş onaylı faturaları "İptal Talebi
 * Oluşturuldu" olarak işaretler (GİB listesi onları hâlâ "Onaylandı" gösterebilir).
 */
export function markCancelRequested(docs: GibDocument[], requested: Set<string>): GibDocument[] {
  if (requested.size === 0) return docs;
  return docs.map((doc) =>
    requested.has(doc.ettn) && isApprovedStatus(doc.onayDurumu)
      ? { ...doc, onayDurumu: CANCEL_REQUESTED_STATUS }
      : doc
  );
}

/** Belge henüz onaylanmamış ve iptal/silinmemiş bir taslak mı? */
export function isPendingDraftStatus(status: string): boolean {
  return !isApprovedStatus(status) && !isCancelledOrDeletedStatus(status);
}
