import { CustomerDraft, customerAddress, customerDisplayName } from "./customer";
import { nextFormNumber } from "./formNumber";
import type { FirmProfile, TreatmentForm } from "./treatment.types";

export type FormErrorField =
  | "musteri"
  | "uygulamaAdresi"
  | "uygulayicilar"
  | "biocides"
  | "uygulamaSekilleri"
  | "digerSekilAciklama"
  | "hedefZararli"
  | "tarih"
  | "bitisTarihi"
  | "baslangicSaati"
  | "bitisSaati"
  | "daireSayisi"
  | "alanM2"
  | "oneriler"
  | "yetkiliAdi"
  | "musteriImza"
  | "firmProfile";

export type FormErrors = Partial<Record<FormErrorField, string>>;

/** Formdaki sırasıyla; eksik alan ararken ilk görünen önce gelsin. */
const FIELD_ORDER: FormErrorField[] = [
  "musteri",
  "uygulamaAdresi",
  "biocides",
  "uygulamaSekilleri",
  "digerSekilAciklama",
  "hedefZararli",
  "tarih",
  "bitisTarihi",
  "baslangicSaati",
  "bitisSaati",
  "daireSayisi",
  "alanM2",
  "oneriler",
  "uygulayicilar",
];

/** Kullanıcının bu ekranda düzelteceği alanlar, yukarıdan aşağıya. */
export function missingFields(errors: FormErrors): FormErrorField[] {
  return FIELD_ORDER.filter((field) => errors[field]);
}

const REQUIRED = "Zorunlu alan";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** YYYY-MM-DD ve takvimde gerçekten var olan bir gün mü (99.99.2026, 31.02.2026 değil)? */
export function isRealDate(value: string | undefined): boolean {
  const m = /^(20\d{2})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const BAD_DATE = "Geçerli bir tarih yazın (GG.AA.YYYY)";

const blank = (value: string | undefined) => !value || !value.trim();

/** Ek-1 formunun zorunlu firma alanları dolu mu? */
export function isProfileComplete(p: FirmProfile | null): p is FirmProfile {
  return Boolean(p) && ![p!.firmaAdi, p!.adres, p!.mesulMudur, p!.izinTarihi, p!.izinSayisi, p!.ekipSorumlusu].some(blank);
}

/** Formun imzaya geçmeden önce dolması gereken alanları (imza hariç). */
export function validateForDraft(form: TreatmentForm, profile: FirmProfile | null): FormErrors {
  const errors: FormErrors = {};

  if (!isProfileComplete(profile)) {
    errors.firmProfile = "Firma bilgileri eksik (izin tarih/sayı, mesul müdür…)";
  }
  if (blank(form.musteriAdi)) errors.musteri = REQUIRED;
  if (blank(form.uygulamaAdresi)) errors.uygulamaAdresi = REQUIRED;
  if (blank(form.uygulayicilar)) errors.uygulayicilar = REQUIRED;
  if (form.biocides.length === 0) errors.biocides = "En az bir ilaç seçin";
  if (form.uygulamaSekilleri.length === 0) errors.uygulamaSekilleri = "Uygulama şeklini seçin";
  if (form.uygulamaSekilleri.includes("diger") && blank(form.digerSekilAciklama)) {
    errors.digerSekilAciklama = "Diğer uygulama şeklini yazın";
  }
  if (blank(form.hedefZararli)) errors.hedefZararli = REQUIRED;
  if (!isRealDate(form.tarih)) errors.tarih = blank(form.tarih) ? REQUIRED : BAD_DATE;
  const end = form.bitisTarihi?.trim() ?? "";
  const bothReal = isRealDate(form.tarih) && isRealDate(end);
  if (end && !isRealDate(end)) {
    errors.bitisTarihi = BAD_DATE;
  } else if (bothReal && end < form.tarih) {
    errors.bitisTarihi = "Bitiş tarihi başlangıçtan önce olamaz";
  }
  const isMultiDay = bothReal && end > form.tarih;

  if (!TIME.test(form.baslangicSaati ?? "")) errors.baslangicSaati = "Saat SS:DD olmalı";
  if (!TIME.test(form.bitisSaati ?? "")) {
    errors.bitisSaati = "Saat SS:DD olmalı";
  } else if (!isMultiDay && TIME.test(form.baslangicSaati ?? "") && form.bitisSaati <= form.baslangicSaati) {
    errors.bitisSaati = "Bitiş saati başlangıçtan sonra olmalı";
  }
  if (form.yerTuru === "mesken" && blank(form.daireSayisi)) errors.daireSayisi = REQUIRED;
  if (blank(form.alanM2)) errors.alanM2 = REQUIRED;
  if (blank(form.oneriler)) errors.oneriler = REQUIRED;

  return errors;
}

/**
 * Başlangıç tarihi değişince bitiş tarihi de kayar: bitiş boşsa, başlangıçla
 * aynı gündeyse ya da yeni başlangıçtan önce kalıyorsa yeni başlangıç olur.
 * Böylece dünkü işin formunu bugün yazmak iki günlük iş gibi görünmez.
 * Bilerek ileri bir güne ayarlanmış bitiş tarihine dokunulmaz.
 *
 * `previousStart`: son geçerli başlangıç tarihi. Kullanıcı tarihi silip yeniden
 * yazarken form.tarih arada yarım kalır ("25.11.202"); karşılaştırma ona göre yapılır.
 */
export function withStartDate(
  form: TreatmentForm,
  tarih: string,
  previousStart: string = form.tarih
): Partial<TreatmentForm> {
  if (!isRealDate(tarih)) return { tarih };
  const end = form.bitisTarihi?.trim() ?? "";
  const followsStart = !isRealDate(end) || end === previousStart || end < tarih;
  return followsStart ? { tarih, bitisTarihi: tarih } : { tarih };
}

/** İmzalanabilir mi? Boş nesne = evet. */
export function validateForSigning(form: TreatmentForm, profile: FirmProfile | null): FormErrors {
  const errors = validateForDraft(form, profile);
  if (blank(form.yetkiliAdi)) errors.yetkiliAdi = "Yetkilinin adını yazın";
  if (blank(form.musteriImzaPng)) errors.musteriImza = "Müşteri imzası gerekli";
  return errors;
}

/** İmzalı ve iptal edilmiş formlar yalnızca görüntülenir. */
export function isReadOnly(form: TreatmentForm): boolean {
  return form.status !== "draft";
}

export function assertEditable(form: TreatmentForm): void {
  if (form.status !== "draft") {
    throw new Error("İmzalı form değiştirilemez");
  }
}

export type LockInput = {
  profile: FirmProfile;
  existingNumbers: string[];
  yetkiliAdi: string;
  musteriImzaPng: string;
  now: Date;
};

/** İmzalı, numaralı, değişmez form üretir; form geçersizse hata fırlatır. */
export function lockForm(form: TreatmentForm, input: LockInput): TreatmentForm {
  assertEditable(form);

  const candidate: TreatmentForm = {
    ...form,
    yetkiliAdi: input.yetkiliAdi.trim(),
    musteriImzaPng: input.musteriImzaPng,
  };

  const errors = validateForSigning(candidate, input.profile);
  const first = Object.values(errors)[0];
  if (first) {
    throw new Error(first);
  }

  const iso = input.now.toISOString();
  return {
    ...candidate,
    status: "signed",
    formNo: nextFormNumber(input.now.getFullYear(), input.existingNumbers),
    signedAt: iso,
    updatedAt: iso,
    firmSnapshot: input.profile,
  };
}

/** İmzalı forma kesilen faturayı bağlar; formun başka hiçbir alanına dokunmaz. */
export function linkInvoice(
  form: TreatmentForm,
  invoice: { ettn: string; belgeNo: string },
  now: Date
): TreatmentForm {
  if (form.status !== "signed") {
    throw new Error("Fatura yalnızca imzalı forma bağlanabilir");
  }
  if (form.invoiceEttn && !form.invoiceCancelling) {
    throw new Error("Bu forma zaten fatura bağlı");
  }
  const { invoiceCancelling: _cancelling, ...rest } = form;
  return {
    ...rest,
    invoiceEttn: invoice.ettn,
    invoiceBelgeNo: invoice.belgeNo,
    updatedAt: now.toISOString(),
  };
}

/** Bağlı taslak fatura silindi: form yeniden "faturasız" olur. Bağ yoksa null. */
export function invoiceDeleted(form: TreatmentForm, now: Date): TreatmentForm | null {
  if (!form.invoiceEttn) return null;
  const { invoiceEttn: _ettn, invoiceBelgeNo: _no, invoiceCancelling: _cancelling, ...rest } = form;
  return { ...rest, updatedAt: now.toISOString() };
}

/** Bağlı fatura için iptal talebi var. Zaten işaretliyse null. */
export function invoiceCancelling(form: TreatmentForm, now: Date): TreatmentForm | null {
  if (!form.invoiceEttn || form.invoiceCancelling) return null;
  return { ...form, invoiceCancelling: true, updatedAt: now.toISOString() };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Önceki formun bilgileriyle (müşteri imzası ve yetkili adı dahil) yeni taslak.
 *
 * - "copy": aynı müşteriye yeni iş. Tarih bugün, başlangıç saati şimdi, bitiş boş;
 *   fatura bağı, imza ve imzalayanın adı taşınmaz; yeni işi müşteri yeniden imzalar.
 * - "correction": aynı işin düzeltmesi. Tarih/saatler ve kesilmiş fatura aynen
 *   kalır (ikinci fatura kesilmesin). Eski form, yenisi kaydedilince iptal olur.
 *
 * Numara, PDF ve firma kopyası taşınmaz; kaydederken yeniden verilir.
 */
export function draftFromForm(
  old: TreatmentForm,
  newId: string,
  now: Date,
  mode: "copy" | "correction"
): TreatmentForm {
  const iso = now.toISOString();
  const {
    formNo: _formNo,
    signedAt: _signedAt,
    firmSnapshot: _snapshot,
    pdfPath: _pdf,
    replacedById: _replacedBy,
    replacesId: _replaces,
    invoiceEttn,
    invoiceBelgeNo,
    invoiceCancelling: cancelling,
    ...rest
  } = old;

  const draft: TreatmentForm = { ...rest, id: newId, status: "draft", createdAt: iso, updatedAt: iso };

  if (mode === "correction") {
    return {
      ...draft,
      replacesId: old.id,
      invoiceEttn,
      invoiceBelgeNo,
      ...(cancelling ? { invoiceCancelling: true } : {}),
    };
  }
  const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  // Düzeltme aynı ziyarette kalır; kopya yeni bir iştir.
  const { visitId: _visitId, musteriImzaPng: _imza, yetkiliAdi: _yetkili, ...copy } = draft;
  return {
    ...copy,
    tarih: today,
    bitisTarihi: today,
    baslangicSaati: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    bitisSaati: "",
  };
}

/**
 * İmza ekranında hazır gelebilecek imza. Yalnız aynı müşterinin aynı işinin
 * düzeltmesinde geçerlidir; müşteri değiştiyse yeniden imza alınır.
 */
export function carriedSignature(
  draft: Pick<TreatmentForm, "musteriAdi" | "musteriImzaPng" | "yetkiliAdi">,
  replaced: Pick<TreatmentForm, "musteriAdi"> | null
): { imza: string; yetkiliAdi: string } {
  const same = Boolean(replaced) && replaced!.musteriAdi.trim() === draft.musteriAdi.trim();
  return same ? { imza: draft.musteriImzaPng ?? "", yetkiliAdi: draft.yetkiliAdi ?? "" } : { imza: "", yetkiliAdi: "" };
}

/**
 * Düzeltme formu kaydedilince eskisi silinmez: "iptal" olur ve yenisine bağlanır.
 * Yalnızca imzalı form iptal edilir (iki düzeltme taslağından ikincisi dokunmaz).
 */
export function markReplaced(old: TreatmentForm, newId: string, now: Date): TreatmentForm | null {
  if (old.status !== "signed") return null;
  return { ...old, status: "cancelled", replacedById: newId, updatedAt: now.toISOString() };
}

/** Firma ekranından açılan formun müşteri alanları. */
export function customerFields(
  customer: CustomerDraft
): Pick<TreatmentForm, "buyerVknTckn" | "musteriAdi" | "uygulamaAdresi" | "customer"> {
  return {
    buyerVknTckn: customer.vknTckn,
    musteriAdi: customerDisplayName(customer),
    uygulamaAdresi: customerAddress(customer),
    customer,
  };
}

/** Ad başka müşteriye çevrilirse bağlı firma bırakılır; yoksa fatura eski firmaya kesilirdi. */
export function renameCustomer(
  form: Pick<TreatmentForm, "customer" | "buyerVknTckn">,
  musteriAdi: string
): Partial<TreatmentForm> {
  if (!form.customer || musteriAdi.trim() === customerDisplayName(form.customer)) return { musteriAdi };
  return { musteriAdi, customer: undefined, buyerVknTckn: "" };
}
