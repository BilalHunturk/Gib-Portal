import dayjs from "dayjs";

import { GibDocument } from "../../../models/gibDocument";
import { mergeDocuments } from "../../../services/gib/documentRange";
import { parseDocumentDate } from "./invoiceListDate";

/** Yeniden eskiye. GİB saat vermediği için aynı günde büyük (yeni) numara üsttedir. */
export function sortByDateDesc(docs: GibDocument[]): GibDocument[] {
  // Tarih her karşılaştırmada değil, belge başına bir kez çözülür.
  return docs
    .map((doc) => ({ doc, time: parseDocumentDate(doc.tarih) }))
    .sort((a, b) => b.time - a.time || (a.doc.belgeNo === b.doc.belgeNo ? 0 : a.doc.belgeNo < b.doc.belgeNo ? 1 : -1))
    .map(({ doc }) => doc);
}

/**
 * Değişen belgeleri listeye işler. Listede olmayan (yeni oluşan) belge yalnız
 * gösterilen tarih aralığındaysa eklenir.
 */
export function applyUpdates(
  current: GibDocument[],
  updated: GibDocument[],
  range: { start: Date; end: Date }
): GibDocument[] {
  const known = new Set(current.map((doc) => doc.ettn));
  const from = dayjs(range.start).startOf("day").valueOf();
  const to = dayjs(range.end).endOf("day").valueOf();
  const relevant = updated.filter((doc) => {
    if (known.has(doc.ettn)) return true;
    const time = parseDocumentDate(doc.tarih);
    return time >= from && time <= to;
  });
  return relevant.length ? sortByDateDesc(mergeDocuments([current, relevant])) : current;
}
