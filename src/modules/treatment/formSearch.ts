import { formatTrDate } from "./formHtml";
import type { TreatmentForm } from "./treatment.types";
import { trNormalize } from "../../utils/trText";

/** Müşteri adı, VKN/TCKN, form no, adres veya tarihte (GG.AA.YYYY) arar. */
export function matchesFormQuery(form: TreatmentForm, query: string): boolean {
  const q = trNormalize(query);
  if (!q) return true;

  return [form.musteriAdi, form.buyerVknTckn, form.formNo ?? "", form.uygulamaAdresi, formatTrDate(form.tarih)].some(
    (field) => trNormalize(String(field ?? "")).includes(q)
  );
}

/** Taslaklar üstte; sonra imza (yoksa güncelleme) zamanına göre en yeni önce. */
export function sortForms(forms: TreatmentForm[]): TreatmentForm[] {
  const time = (f: TreatmentForm) => f.signedAt ?? f.updatedAt;
  return [...forms].sort((a, b) => {
    const draftA = a.status === "draft" ? 0 : 1;
    const draftB = b.status === "draft" ? 0 : 1;
    if (draftA !== draftB) return draftA - draftB;
    // ISO tarihler: düz karşılaştırma yeter.
    return time(a) === time(b) ? 0 : time(a) < time(b) ? 1 : -1;
  });
}
