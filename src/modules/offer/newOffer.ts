import * as Crypto from "expo-crypto";

import { searchBuyers } from "../buyers/buyerRepository";
import { initPlanTables, listPlans } from "../plan/planDb";
import type { Offer } from "./offer.types";
import { getOfferText, initOfferTables, saveOffer } from "./offerDb";
import { applyPlan, createOffer, planFor } from "./offerRules";
import { trLower } from "../../utils/trText";

/** Müşteriye yeni teklif açar; adres kayıtlı alıcıdan, ekipman ve sıklık risk analizinden gelir. */
export async function startOffer(musteriAdi: string, yer?: string): Promise<Offer> {
  await initOfferTables();
  await initPlanTables();
  const name = musteriAdi.trim();
  let place = yer?.trim() ?? "";
  if (!place) {
    const same = (n: string) => trLower(n.trim()) === trLower(name);
    const buyer = (await searchBuyers(name, 10).catch(() => [])).find((b) => same(b.displayName));
    place = [buyer?.adres, buyer?.mahalleSemtIlce, buyer?.sehir].filter(Boolean).join(", ");
  }
  const offer = createOffer(Crypto.randomUUID(), name, place, await getOfferText(), new Date());
  const plan = planFor(await listPlans(), name);
  const filled = plan ? applyPlan(offer, plan) : offer;
  await saveOffer(filled);
  return filled;
}
