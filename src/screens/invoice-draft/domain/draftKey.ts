import type { InvoiceDraftFormSnapshot } from "../types";

/** Formun içeriği; kalemlerin ekrandaki kimlikleri sayılmaz. İki anın karşılaştırılması için. */
export function draftKey(form: InvoiceDraftFormSnapshot): string {
  return JSON.stringify({ ...form, lines: form.lines.map(({ id: _id, ...line }) => line) });
}
