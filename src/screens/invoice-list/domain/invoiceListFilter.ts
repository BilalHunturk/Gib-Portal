import dayjs from "dayjs";

import { GibDocument, isApprovedStatus, isPendingDraftStatus } from "../../../models/gibDocument";

export type StatusFilter = "all" | "draft" | "approved";

const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

function normalize(value: string) {
  return value.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
}

export function matchesStatus(doc: GibDocument, status: StatusFilter) {
  if (status === "all") return true;
  if (status === "approved") return isApprovedStatus(doc.onayDurumu);
  return isPendingDraftStatus(doc.onayDurumu);
}

/** Alıcı adı, belge no, VKN/TCKN veya ETTN içinde arar. */
export function matchesQuery(doc: GibDocument, query: string) {
  const q = normalize(query);
  if (!q) return true;

  return [doc.alici, doc.belgeNo, doc.aliciVknTckn, doc.ettn].some((field) =>
    normalize(String(field ?? "")).includes(q)
  );
}

export function filterDocuments(
  docs: GibDocument[],
  { query, status }: { query: string; status: StatusFilter }
) {
  return docs.filter((doc) => matchesStatus(doc, status) && matchesQuery(doc, query));
}

/** Arama uygulanmış listeye göre durum sayıları (filtre düğmelerinde gösterilir). */
export function countByStatus(docs: GibDocument[], query: string) {
  const searched = docs.filter((doc) => matchesQuery(doc, query));
  const approved = searched.filter((doc) => isApprovedStatus(doc.onayDurumu)).length;
  const draft = searched.filter((doc) => isPendingDraftStatus(doc.onayDurumu)).length;

  return { all: searched.length, approved, draft };
}

/** "1–9 Kasım 2026", "28 Ekim – 3 Kasım 2026", "30 Aralık 2025 – 2 Ocak 2026" */
export function formatDateRange(start: Date, end: Date) {
  const s = dayjs(start);
  const e = dayjs(end);
  const month = (d: dayjs.Dayjs) => MONTHS[d.month()];

  if (s.isSame(e, "day")) {
    return `${e.date()} ${month(e)} ${e.year()}`;
  }
  if (s.year() !== e.year()) {
    return `${s.date()} ${month(s)} ${s.year()} – ${e.date()} ${month(e)} ${e.year()}`;
  }
  if (s.month() !== e.month()) {
    return `${s.date()} ${month(s)} – ${e.date()} ${month(e)} ${e.year()}`;
  }
  return `${s.date()}–${e.date()} ${month(e)} ${e.year()}`;
}
