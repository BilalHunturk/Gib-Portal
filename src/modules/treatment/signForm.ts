import { lockForm, markReplaced } from "./formRules";
import type { FirmProfile, TreatmentForm } from "./treatment.types";

export type SignDeps = {
  getForm: (id: string) => Promise<TreatmentForm | null>;
  getFirmProfile: () => Promise<FirmProfile | null>;
  allFormNumbers: () => Promise<string[]>;
  saveForm: (form: TreatmentForm) => Promise<void>;
  renderPdf: (form: TreatmentForm, profile: FirmProfile) => Promise<string>;
  now: () => Date;
};

/**
 * Formu imzalar: kilitler, numara verir ve PDF'ten ÖNCE kaydeder. Böylece PDF
 * üretimi veya uygulama yarıda kalsa da imzalı form kaybolmaz; PDF sonra
 * ensureFormPdf ile yeniden üretilebilir.
 */
export async function signForm(
  formId: string,
  input: { yetkiliAdi: string; musteriImzaPng: string },
  deps: SignDeps
): Promise<TreatmentForm> {
  const form = await deps.getForm(formId);
  if (!form) {
    throw new Error("Form bulunamadı");
  }

  const profile = await deps.getFirmProfile();
  if (!profile) {
    throw new Error("Firma bilgileri eksik");
  }

  const locked = lockForm(form, {
    profile,
    existingNumbers: await deps.allFormNumbers(),
    yetkiliAdi: input.yetkiliAdi,
    musteriImzaPng: input.musteriImzaPng,
    now: deps.now(),
  });

  await deps.saveForm(locked);

  // Düzeltme formu: eskisi ancak yenisi kaydedildikten sonra iptal olur.
  if (locked.replacesId) {
    const old = await deps.getForm(locked.replacesId);
    const cancelled = old ? markReplaced(old, locked.id, deps.now()) : null;
    if (cancelled) {
      await deps.saveForm(cancelled);
    }
  }

  const pdfPath = await deps.renderPdf(locked, profile);
  // PDF hazırlanırken forma başka bir şey (ör. fatura bağı) yazılmış olabilir.
  const saved = await deps.getForm(locked.id);
  const withPdf = { ...(saved?.status === "signed" ? saved : locked), pdfPath };
  await deps.saveForm(withPdf);
  return withPdf;
}
