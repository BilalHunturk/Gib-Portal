import { firmToBuyer } from "../firms/firmBuyer";
import { getFirm } from "../firms/firmDb";
import { CustomerDraft, customerFromBuyer, emptyCustomer } from "../treatment/customer";
import { listForms } from "../treatment/treatmentDb";
import type { TreatmentForm } from "../treatment/treatment.types";
import type { Visit } from "./agenda.types";
import { initAgendaTables } from "./agendaDb";

/** Kaydın Ek-1 formu; yoksa yeni form için müşterisi. */
export async function visitFormTarget(visit: Visit): Promise<{ form: TreatmentForm | null; customer: CustomerDraft }> {
  await initAgendaTables();
  const form = (await listForms()).find((f) => f.visitId === visit.id && f.status !== "cancelled") ?? null;
  const firm = visit.firmId ? await getFirm(visit.firmId) : null;
  return { form, customer: firm ? customerFromBuyer(firmToBuyer(firm)) : { ...emptyCustomer(), unvan: visit.ad } };
}
