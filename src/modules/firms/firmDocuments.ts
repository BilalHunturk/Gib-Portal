import type { Offer } from "../offer/offer.types";
import type { PlacementPlan } from "../plan/plan.types";
import type { TreatmentForm } from "../treatment/treatment.types";
import type { Firm } from "./firm.types";
import { firmIdOf, fold } from "./firmRules";

export type FirmDocuments = { forms: TreatmentForm[]; plans: PlacementPlan[]; offers: Offer[] };

/** Kimliksiz alıcı numarası kimlik sayılmaz. */
const realNumber = (vkn: string) => (firmIdOf(vkn, "").startsWith("vkn:") ? vkn.replace(/\D/g, "") : "");

/**
 * Firmanın belgeleri. İki tarafta da VKN varsa ona, yoksa ada bakılır; teklif ve
 * risk analizinde yalnız ad vardır. `names`: firmanın faturalarında geçen adlar.
 */
export function documentsOf(firm: Pick<Firm, "ad" | "vknTckn">, names: string[], all: FirmDocuments): FirmDocuments {
  const own = new Set([firm.ad, ...names].map(fold).filter(Boolean));
  const byName = (name: string) => own.has(fold(name));
  const number = realNumber(firm.vknTckn);
  return {
    forms: all.forms.filter((f) => {
      const other = realNumber(f.buyerVknTckn ?? "");
      return number && other ? number === other : byName(f.musteriAdi);
    }),
    plans: all.plans.filter((p) => byName(p.musteriAdi)),
    offers: all.offers.filter((o) => byName(o.musteriAdi)),
  };
}
