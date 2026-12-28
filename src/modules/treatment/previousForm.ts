import { formFirmFinder } from "../agenda/agendaRules";
import { initFirmTables, listFirmAliases, listFirmNames } from "../firms/firmDb";
import { fold } from "../firms/firmRules";
import type { Biocide, TreatmentForm } from "./treatment.types";
import { listForms } from "./treatmentDb";

/** Her ziyarette büyük ölçüde aynı kalan alanlar. Tarih, saat, imza ve yetkili burada yoktur. */
export type RepeatedWork = Pick<
  TreatmentForm,
  "biocides" | "uygulamaSekilleri" | "digerSekilAciklama" | "hedefZararli" | "yerTuru" | "daireSayisi" | "alanM2" | "oneriler"
>;

type Who = Pick<TreatmentForm, "buyerVknTckn" | "musteriAdi" | "uygulamaAdresi">;
export type PreviousFormFinder = (who: Who) => TreatmentForm | null;

export const EMPTY_WORK: RepeatedWork = {
  biocides: [],
  uygulamaSekilleri: [],
  digerSekilAciklama: "",
  hedefZararli: "",
  yerTuru: "isyeri",
  daireSayisi: "",
  alanM2: "",
  oneriler: "",
};

export function workOf(form: TreatmentForm): RepeatedWork {
  return {
    biocides: form.biocides,
    uygulamaSekilleri: form.uygulamaSekilleri,
    digerSekilAciklama: form.digerSekilAciklama ?? "",
    hedefZararli: form.hedefZararli,
    yerTuru: form.yerTuru,
    daireSayisi: form.daireSayisi ?? "",
    alanM2: form.alanM2,
    oneriler: form.oneriler,
  };
}

/** Kullanıcı bu alanlara dokunmadı mı? Dokunduysa üstüne yazılmaz. `filled`: kendiliğinden gelen hal. */
export function isUntouched(form: TreatmentForm, filled: RepeatedWork | null): boolean {
  const current = JSON.stringify(workOf(form));
  return current === JSON.stringify(EMPTY_WORK) || (filled !== null && current === JSON.stringify(filled));
}

const plain = (address: string) => fold(address).replace(/[^a-z0-9]+/g, " ").trim();

/** Adresin biri diğerini içeriyorsa (formda "kat 2" eklenmiş gibi) aynı yer sayılır. */
function samePlace(a: string, b: string): boolean {
  const [x, y] = [` ${plain(a)} `, ` ${plain(b)} `];
  return !x.trim() || !y.trim() || x.includes(y) || y.includes(x);
}

/**
 * Önceki formdan yeni forma gelecek bilgiler.
 *
 * - İlacın ruhsat bilgisi güncel listeden, miktarı önceki formdan alınır;
 *   listeden silinmiş ilaç gelmez.
 * - Firmanın başka bir adresiyse alan ve daire sayısı boş kalır.
 */
export function repeatWork(previous: TreatmentForm, catalog: Biocide[], uygulamaAdresi: string): RepeatedWork {
  const biocides = previous.biocides.flatMap((used) => {
    const current =
      catalog.find((b) => b.id === used.biocideId) ?? catalog.find((b) => fold(b.ticariAd) === fold(used.ticariAd));
    if (!current) return [];
    const { id, ...rest } = current;
    return [{ ...rest, biocideId: id, ambalajMiktari: used.ambalajMiktari || rest.ambalajMiktari }];
  });
  const work = { ...workOf(previous), biocides };
  return samePlace(previous.uygulamaAdresi, uygulamaAdresi) ? work : { ...work, alanM2: "", daireSayisi: "" };
}

/** Aynı müşterinin en yeni imzalı formu; firmanın birden çok adresi varsa önce aynı adresinki. */
export function previousFormFinder(
  forms: TreatmentForm[],
  firmOf: (form: Pick<TreatmentForm, "buyerVknTckn" | "musteriAdi">) => string | null
): PreviousFormFinder {
  const signed = forms
    .filter((f) => f.status === "signed")
    .map((f) => ({ f, at: `${f.tarih} ${f.signedAt ?? ""}` }))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .map(({ f }) => f);
  return (who) => {
    const name = fold(who.musteriAdi.trim());
    if (!name) return null;
    const firm = firmOf(who);
    const own = signed.filter((f) => {
      const other = firmOf(f);
      // Kayıtlı firması bulunamayan elle yazılmış müşteride yalnız ad vardır.
      return firm || other ? firm === other : fold(f.musteriAdi.trim()) === name;
    });
    return own.find((f) => who.uygulamaAdresi.trim() && samePlace(f.uygulamaAdresi, who.uygulamaAdresi)) ?? own[0] ?? null;
  };
}

export async function loadPreviousForms(): Promise<PreviousFormFinder> {
  await initFirmTables();
  const [forms, names, aliases] = await Promise.all([listForms(), listFirmNames(), listFirmAliases()]);
  return previousFormFinder(forms, formFirmFinder(names, aliases));
}
