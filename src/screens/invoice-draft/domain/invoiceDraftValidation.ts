import { parseTrNumber } from "../../../utils/money";
import { DraftLineForm, InvoiceDraftFormSnapshot } from "../types";

/** Alan anahtarı -> hata mesajı. Kalem alanları `lineErrorKey` ile adlandırılır. */
export type DraftFieldErrors = Record<string, string>;

export function lineErrorKey(
  lineId: string,
  field: keyof Omit<DraftLineForm, "id">
): string {
  return `line.${lineId}.${field}`;
}

/**
 * Formdaki tüm hataları alan bazında toplar. Sıra, ekrandaki sıradır;
 * ilk hata kullanıcıya özet olarak gösterilir.
 */
export function collectInvoiceDraftErrors(
  form: InvoiceDraftFormSnapshot
): DraftFieldErrors {
  const errors: DraftFieldErrors = {};
  const cleanVknTckn = form.vknTckn.trim();

  if (!cleanVknTckn) {
    errors.vknTckn = form.buyerType === "corporate" ? "VKN giriniz." : "TCKN giriniz.";
  } else if (!/^\d+$/.test(cleanVknTckn)) {
    errors.vknTckn = "Sadece rakam giriniz.";
  } else if (form.buyerType === "corporate" && cleanVknTckn.length !== 10) {
    errors.vknTckn = "Kurumsal alıcı için VKN 10 haneli olmalıdır.";
  } else if (form.buyerType === "person" && cleanVknTckn.length !== 11) {
    errors.vknTckn = "Şahıs alıcı için TCKN 11 haneli olmalıdır.";
  }

  if (form.buyerType === "corporate") {
    if (!form.aliciUnvan.trim()) {
      errors.aliciUnvan = "Alıcı unvanı giriniz.";
    }
  } else {
    if (!form.aliciAdi.trim()) {
      errors.aliciAdi = "Alıcı adı giriniz.";
    }
    if (!form.aliciSoyadi.trim()) {
      errors.aliciSoyadi = "Alıcı soyadı giriniz.";
    }
  }

  if (!form.vergiDairesi.trim()) {
    errors.vergiDairesi = "Vergi dairesi giriniz.";
  }

  if (!form.adres.trim()) {
    errors.adres = "Adres giriniz.";
  }

  if (!form.mahalleSemtIlce.trim()) {
    errors.mahalleSemtIlce = "Mahalle / Semt / İlçe bilgisi giriniz.";
  }

  if (!form.sehir.trim()) {
    errors.sehir = "Şehir giriniz.";
  }

  if (form.lines.length === 0) {
    errors.lines = "En az bir mal/hizmet kalemi ekleyiniz.";
  }

  form.lines.forEach((line, index) => {
    const lineNo = index + 1;
    const key = (field: keyof Omit<DraftLineForm, "id">) => lineErrorKey(line.id, field);

    if (!line.malHizmet.trim()) {
      errors[key("malHizmet")] = `${lineNo}. kalemde mal/hizmet adı giriniz.`;
    }

    const miktar = parseTrNumber(line.miktar);
    if (miktar === null || miktar <= 0) {
      errors[key("miktar")] = `${lineNo}. kalemde miktar 0'dan büyük olmalıdır.`;
    }

    const birimFiyat = parseTrNumber(line.birimFiyat);
    if (birimFiyat === null || birimFiyat <= 0) {
      errors[key("birimFiyat")] = `${lineNo}. kalemde birim fiyat 0'dan büyük olmalıdır.`;
    }

    const kdvOrani = parseTrNumber(line.kdvOrani);
    if (kdvOrani === null || kdvOrani < 0 || kdvOrani > 100) {
      errors[key("kdvOrani")] = `${lineNo}. kalemde KDV oranı 0–100 arasında olmalıdır.`;
    }

    const iskontoOrani = line.iskontoOrani.trim() ? parseTrNumber(line.iskontoOrani) : 0;
    if (iskontoOrani === null || iskontoOrani < 0) {
      errors[key("iskontoOrani")] = `${lineNo}. kalemde iskonto/artırım oranı geçerli olmalıdır.`;
    } else if (line.iskontoArttm === "İskonto" && iskontoOrani > 100) {
      errors[key("iskontoOrani")] = `${lineNo}. kalemde iskonto oranı %100'den büyük olamaz.`;
    }
  });

  return errors;
}

/** İlk hatanın mesajı; hata yoksa boş string. */
export function validateInvoiceDraftForm(form: InvoiceDraftFormSnapshot) {
  const errors = collectInvoiceDraftErrors(form);
  const first = Object.values(errors)[0];
  return first ?? "";
}
