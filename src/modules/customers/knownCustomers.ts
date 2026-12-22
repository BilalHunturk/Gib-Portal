import { listBuyerNames } from "../buyers/buyerRepository";
import { initTreatmentTables, listForms } from "../treatment/treatmentDb";

/** Daha önce ilaçlama formu yazılan veya fatura kesilen müşterilerin adları. */
export async function knownCustomers(): Promise<string[]> {
  await initTreatmentTables();
  const [forms, buyers] = await Promise.all([listForms(), listBuyerNames()]);
  const names = [...forms.map((f) => f.musteriAdi), ...buyers];
  return Array.from(new Set(names.map((n) => n?.trim()).filter((n): n is string => Boolean(n))));
}
