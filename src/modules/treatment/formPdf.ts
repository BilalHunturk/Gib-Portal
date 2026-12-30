import * as FileSystem from "expo-file-system/legacy";

import { printToPdf } from "../../utils/printPdf";
import { safeFileName } from "../../utils/fileName";
import { buildTreatmentFormHtml } from "./formHtml";
import type { FirmProfile, TreatmentForm } from "./treatment.types";

const A4 = { width: 595, height: 842 };

function treatmentDir(): string {
  return `${FileSystem.documentDirectory}treatment/`;
}

export function treatmentPdfName(form: TreatmentForm): string {
  const no = form.formNo ?? "taslak";
  const customer = safeFileName(form.musteriAdi).slice(0, 40) || "musteri";
  return `Ilaclama-${no}-${customer}.pdf`;
}

/** Formun PDF'ini üretip uygulama klasörüne yazar; dosya yolunu döner. */
export async function renderTreatmentFormPdf(
  form: TreatmentForm,
  profile: FirmProfile
): Promise<string> {
  const { uri } = await printToPdf({
    html: buildTreatmentFormHtml(form, profile),
    ...A4,
  });

  const dir = treatmentDir();
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);

  const target = dir + treatmentPdfName(form);
  await FileSystem.deleteAsync(target, { idempotent: true });
  await FileSystem.moveAsync({ from: uri, to: target });
  return target;
}

/** Formun telefonda kayıtlı PDF dosyasını siler (yoksa sessizce geçer). */
export async function deleteFormPdf(form: TreatmentForm): Promise<void> {
  if (form.pdfPath) {
    await FileSystem.deleteAsync(form.pdfPath, { idempotent: true });
  }
}

/**
 * Kayıtlı PDF varsa onu, yoksa (silinmiş, telefon değişmiş…) formun
 * verisinden yeniden üretip yeni yolu döner. Çağıran yolu kaydetmeli.
 */
export async function ensureFormPdf(form: TreatmentForm, profile: FirmProfile): Promise<string> {
  if (form.pdfPath) {
    const info = await FileSystem.getInfoAsync(form.pdfPath);
    if (info.exists) {
      return form.pdfPath;
    }
  }
  return renderTreatmentFormPdf(form, profile);
}
