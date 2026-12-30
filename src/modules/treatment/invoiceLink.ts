import { trLower } from "../../utils/trText";
import {
  GibDocument,
  isApprovedStatus,
  isCancelRequestedStatus,
  isCancelledOrDeletedStatus,
} from "../../models/gibDocument";
import { invoiceCancelling, invoiceDeleted } from "./formRules";
import { getForm, initTreatmentTables, listForms, saveForm } from "./treatmentDb";

/** Fatura silinmiş ya da iptal sürecinde mi? Reddedilen talep faturayı değiştirmez. */
function isClosed(status: string): boolean {
  return isCancelledOrDeletedStatus(status) && !isApprovedStatus(status) && !trLower(status).includes("redd");
}

/**
 * Silinen ya da iptali istenen faturanın formunu yeniden faturalanabilir yapar.
 * Taslak silindiyse bağ kalkar; iptal talebinde bağ kalır (alıcı onaylayana
 * kadar fatura geçerlidir), yeni fatura sorularak kesilir.
 */
export async function syncFormInvoices(documents: GibDocument[]): Promise<void> {
  const closed = new Map(
    documents
      .filter((doc) => doc.ettn && isClosed(doc.onayDurumu))
      .map((doc) => [doc.ettn, isCancelRequestedStatus(doc.onayDurumu) ? invoiceCancelling : invoiceDeleted])
  );
  if (closed.size === 0) return;

  await initTreatmentTables();
  for (const listed of await listForms()) {
    const change = listed.invoiceEttn ? closed.get(listed.invoiceEttn) : undefined;
    // Listede imzalar yoktur; kaydetmek için formun tamamı okunur.
    const form = change && change(listed, new Date()) ? await getForm(listed.id) : null;
    // Arada yeni fatura bağlandıysa ona dokunulmaz.
    const changed = form && change && form.invoiceEttn === listed.invoiceEttn ? change(form, new Date()) : null;
    if (changed) await saveForm(changed);
  }
}
