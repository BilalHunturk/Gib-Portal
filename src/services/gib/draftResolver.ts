import { GibDocument } from "../../models/gibDocument";

/**
 * GİB, Mayıs 2026'dan beri istemcinin gönderdiği `faturaUuid` değerini kabul
 * etmiyor; ETTN'yi kendisi atıyor ve oluşturma cevabında döndürmüyor.
 * Oluşan taslağı bulmak için işlemden önceki ve sonraki gün listesini
 * karşılaştırıyoruz. Tahmin yapmıyoruz: tek bir yeni belge yoksa "bulunamadı"
 * ya da "belirsiz" diyoruz.
 */
export type DraftResolution =
  | { status: "found"; document: GibDocument }
  | { status: "not_found" }
  | { status: "ambiguous"; candidates: GibDocument[] };

function normalizeId(value: string | undefined) {
  return String(value ?? "").replace(/\s+/g, "");
}

/**
 * @param before İşlemden önceki liste. Alınamadıysa null; o zaman yalnızca
 *               VKN/TCKN'si açıkça eşleşen belgeler aday sayılır.
 */
export function findNewDraft(
  before: GibDocument[] | null,
  after: GibDocument[],
  vknTckn: string
): DraftResolution {
  const expectedId = normalizeId(vknTckn);
  const knownEttns = new Set((before ?? []).map((doc) => doc.ettn).filter(Boolean));

  const candidates = after.filter((doc) => {
    if (!doc.ettn || knownEttns.has(doc.ettn)) {
      return false;
    }

    const docId = normalizeId(doc.aliciVknTckn);

    if (before === null) {
      // Karşılaştıracak liste yoksa sadece kesin VKN/TCKN eşleşmesine güven.
      return Boolean(expectedId) && docId === expectedId;
    }

    // Listede VKN/TCKN varsa eşleşmeli; yoksa yeni olması yeterli.
    return !docId || !expectedId || docId === expectedId;
  });

  if (candidates.length === 1) {
    return { status: "found", document: candidates[0] };
  }

  if (candidates.length === 0) {
    return { status: "not_found" };
  }

  return { status: "ambiguous", candidates };
}
