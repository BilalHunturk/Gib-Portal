import { GibDocument, isPendingDraftStatus } from "../../../models/gibDocument";

/** SMS ile onaylanabilecek belgeler: ETTN'si olan, henüz onaylanmamış ve silinmemiş/iptal edilmemiş taslaklar. */
export function approvableDocuments(docs: GibDocument[]): GibDocument[] {
  return docs.filter((doc) => Boolean(doc.ettn) && isPendingDraftStatus(doc.onayDurumu));
}

/** Seçimi ETTN ile açıp kapatır; yeni bir Set döner. */
export function toggleSelection(selected: ReadonlySet<string>, ettn: string): Set<string> {
  const next = new Set(selected);
  if (next.has(ettn)) {
    next.delete(ettn);
  } else {
    next.add(ettn);
  }
  return next;
}

/**
 * Seçili ETTN'lere karşılık gelen onaylanabilir belgeler, listedeki sırayla.
 * Liste yenilenip onaylanan/kaybolan belgeler seçimden kendiliğinden düşer.
 */
export function selectedDocuments(
  docs: GibDocument[],
  selected: ReadonlySet<string>
): GibDocument[] {
  return approvableDocuments(docs).filter((doc) => selected.has(doc.ettn));
}
