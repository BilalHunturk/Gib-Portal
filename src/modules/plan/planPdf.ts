import * as FileSystem from "expo-file-system/legacy";

import { printToPdf } from "../../utils/printPdf";
import { safeFileName } from "../../utils/fileName";
import type { FirmProfile } from "../treatment/treatment.types";
import type { PlacementPlan, PlanPdf, PlanPdfKind } from "./plan.types";
import { reservePlanNo } from "./planDb";
import { nextBelge, textHash, toIsoDate, validYetkili } from "./planDocument";
import { buildPlanHtml } from "./planHtml";

/** Planın PDF'leri `plans/<plan>/` klasöründe birikir; yenisi eskisinin üzerine yazılmaz. */

const A4_LANDSCAPE = { width: 842, height: 595 };

const planDir = (planId: string) => `${FileSystem.documentDirectory}plans/${planId}/`;
export const planPdfUri = (planId: string, pdf: PlanPdf) => planDir(planId) + pdf.dosya;

const exists = async (uri: string) => (await FileSystem.getInfoAsync(uri)).exists;

/** Belge numarasını ve yenileme tarihini işler. Çağıran, PDF'ten önce planı kaydetmeli. */
export async function prepareBelge(plan: PlacementPlan, now: Date): Promise<PlacementPlan> {
  const no = plan.belge?.no ?? (await reservePlanNo(now.getFullYear()));
  const belge = nextBelge(plan, toIsoDate(now), no);
  return belge === plan.belge ? plan : { ...plan, belge };
}

/** PDF'i üretir. Birebir aynısı arşivde duruyorsa yeni dosya açılmaz, o döner. */
export async function createPlanPdf(
  plan: PlacementPlan,
  firm: FirmProfile,
  kind: PlanPdfKind,
  id: string,
  now: Date
): Promise<PlanPdf> {
  if (!plan.belge) throw new Error("Belge numarası verilmemiş.");
  const html = buildPlanHtml(plan, plan.belge, firm, kind);
  const hash = textHash(html);
  const same = (plan.pdfs ?? []).find((p) => p.hash === hash);
  if (same && (await exists(planPdfUri(plan.id, same)))) return same;

  const { uri } = await printToPdf({ html, ...A4_LANDSCAPE });
  const tarih = toIsoDate(now);
  const customer = safeFileName(plan.musteriAdi).slice(0, 40) || "musteri";
  const base = `${kind === "tam" ? "Risk-Analizi" : "Yerlesim-Plani"}-${plan.belge.no}-${customer}-${tarih}`;
  const dir = planDir(plan.id);
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  let dosya = `${base}.pdf`;
  for (let i = 2; await exists(dir + dosya); i++) dosya = `${base}-${i}.pdf`;
  await FileSystem.moveAsync({ from: uri, to: dir + dosya });
  return { id, kind, tarih, dosya, hash, imzali: kind === "tam" && Boolean(validYetkili(plan)) };
}

export async function deletePlanFiles(planId: string): Promise<void> {
  await FileSystem.deleteAsync(planDir(planId), { idempotent: true });
}
