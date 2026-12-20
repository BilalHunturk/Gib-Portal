import type { PlacementPlan, PlanBelge } from "./plan.types";
import { riskOf } from "./planRisk";

/** Belge numarası, tarihleri ve imzanın geçerliliği. */

const pad = (n: number) => String(n).padStart(2, "0");

/** Telefonun yerel tarihi, YYYY-MM-DD. */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Metnin kısa özeti (cyrb53); güvenlik için değil, "değişti mi?" sorusu için. */
export function textHash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Belgede yazanların özeti; imza, belge no ve PDF kayıtları içerik sayılmaz. */
export function contentKey(plan: PlacementPlan): string {
  return textHash(
    JSON.stringify([
      plan.musteriAdi,
      plan.hazirlayan ?? "",
      plan.sections.map((s) => ({ ...s, drawing: { ...s.drawing, seq: 0 } })),
      riskOf(plan),
    ])
  );
}

/** İşletme yetkilisinin imzası; imzadan sonra içerik değiştiyse geçersizdir. */
export function validYetkili(plan: PlacementPlan) {
  return plan.yetkili && plan.yetkili.key === contentKey(plan) ? plan.yetkili : undefined;
}

/**
 * PDF alınırken belge bilgisi: ilk seferde numara ve tarih, içerik değiştiyse
 * yenileme tarihi. İçerik aynıysa hiçbir şey değişmez.
 */
export function nextBelge(plan: PlacementPlan, today: string, newNo: string): PlanBelge {
  const key = contentKey(plan);
  const { belge } = plan;
  if (!belge) return { no: newNo, tarih: today, key };
  if (belge.key === key) return belge;
  return { ...belge, key, ...(today !== belge.tarih ? { yenileme: today } : null) };
}

/** Elle seçilmediyse belgenin son tarihinden bir yıl sonrası. */
export function nextReviewDate(plan: PlacementPlan, today: string): string {
  const chosen = riskOf(plan).sonrakiGozden;
  if (chosen) return chosen;
  const base = fromIsoDate(plan.belge?.yenileme ?? plan.belge?.tarih ?? today);
  return toIsoDate(new Date(base.getFullYear() + 1, base.getMonth(), base.getDate(), 12));
}
