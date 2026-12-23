import * as Crypto from "expo-crypto";

import type { PlacementPlan } from "./plan.types";
import { createPlan, initPlanTables, savePlan } from "./planDb";

/** Müşteriye yeni risk analizi (kroki) açar. */
export async function startPlan(musteriAdi: string): Promise<PlacementPlan> {
  await initPlanTables();
  const plan = createPlan(Crypto.randomUUID(), musteriAdi, new Date());
  await savePlan(plan);
  return plan;
}
