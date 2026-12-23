import dayjs from "dayjs";

import type { TreatmentForm } from "../treatment/treatment.types";

/** Daha eski faturasız formlar hatırlatılmaz; herkes faturayı formdan kesmiyor. */
export const UNINVOICED_DAYS = 30;
const RECENT_COUNT = 5;

export type HomeSummary = { unsigned: number; uninvoiced: number; recent: TreatmentForm[] };

export const isUnsigned = (form: TreatmentForm) => form.status === "draft";

/** İmzalı, faturasız ve ilaçlaması son 30 günde bitmiş. `today` YYYY-MM-DD. */
export function isUninvoiced(form: TreatmentForm, today: string): boolean {
  const from = dayjs(today).subtract(UNINVOICED_DAYS, "day").format("YYYY-MM-DD");
  return form.status === "signed" && !form.invoiceEttn && (form.bitisTarihi?.trim() || form.tarih) >= from;
}

export function homeSummary(forms: TreatmentForm[], today: string): HomeSummary {
  const key = (f: TreatmentForm) => `${f.tarih} ${f.updatedAt}`;
  return {
    unsigned: forms.filter(isUnsigned).length,
    uninvoiced: forms.filter((f) => isUninvoiced(f, today)).length,
    recent: forms
      .filter((f) => f.status !== "cancelled")
      .sort((a, b) => (key(a) < key(b) ? 1 : -1))
      .slice(0, RECENT_COUNT),
  };
}
