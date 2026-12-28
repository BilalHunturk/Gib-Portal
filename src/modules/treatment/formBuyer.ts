import { formFirmFinder } from "../agenda/agendaRules";
import type { SavedBuyer } from "../buyers/buyer.types";
import { getBuyerByNumber } from "../buyers/buyerRepository";
import { firmToBuyer } from "../firms/firmBuyer";
import { firmsByIds, initFirmTables, listFirmAliases, listFirmNames } from "../firms/firmDb";
import { hasRealNumber } from "../firms/firmRules";
import type { TreatmentForm } from "./treatment.types";

/**
 * Formun müşterisinin kayıtlı bilgisi ve kendi son faturası. Önce vergi
 * numarasına, numara yoksa ada bakılır. Bulunamazsa null.
 */
export async function savedBuyerForForm(
  form: Pick<TreatmentForm, "buyerVknTckn" | "musteriAdi">
): Promise<SavedBuyer | null> {
  await initFirmTables();
  const [names, aliases] = await Promise.all([listFirmNames(), listFirmAliases()]);
  const firmId = formFirmFinder(names, aliases)(form);
  const record = firmId ? (await firmsByIds([firmId]))[0] : undefined;
  const firm = record ? firmToBuyer(record) : null;

  // 11111111111 bütün kimliksiz alıcıların ortak numarasıdır; o kayıt başka bir müşterinin fiyatını taşır.
  const number = hasRealNumber(form.buyerVknTckn) ? form.buyerVknTckn : firm?.vknTckn ?? "";
  const saved = hasRealNumber(number) ? await getBuyerByNumber(number) : null;
  if (!saved || !firm) return saved ?? firm;

  // Fatura GİB'in kendi sayfasından da kesilmiş olabilir; hangisi yeniyse onun kalemleri geçerlidir.
  const firmNewer =
    Boolean(firm.lastInvoice) && record!.firm.ayrintiDurumu === "tamam" && record!.firm.sonFatura > saved.lastUsedAt.slice(0, 10);
  return firmNewer || !saved.lastInvoice ? { ...saved, lastInvoice: firm.lastInvoice, lastInvoiceJson: firm.lastInvoiceJson } : saved;
}
