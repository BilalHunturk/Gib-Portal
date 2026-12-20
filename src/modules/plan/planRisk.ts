import {
  EQUIPMENT, PlacementPlan, PlanEquipment, PlanRisk, RiskZone, Score, Siklik, equipmentCode, equipmentInfo,
} from "./plan.types";
import { equipmentLabels } from "./planRooms";

/** Risk tablosunun kuralları. Hepsi saf işlevdir; plan değiştirilmez, yenisi döner. */

export type RiskLevel = "dusuk" | "orta" | "yuksek";

export const LEVEL_LABEL: Record<RiskLevel, string> = { dusuk: "Düşük", orta: "Orta", yuksek: "Yüksek" };

/** Sıktan seyreğe. */
export const SIKLIK: ReadonlyArray<{ key: Siklik; ad: string; ziyaret: string }> = [
  { key: "haftalik", ad: "Haftada bir", ziyaret: "Haftada 1 ziyaret" },
  { key: "15gun", ad: "15 günde bir", ziyaret: "Ayda 2 ziyaret" },
  { key: "aylik", ad: "Ayda bir", ziyaret: "Ayda 1 ziyaret" },
  { key: "2ay", ad: "2 ayda bir", ziyaret: "2 ayda 1 ziyaret" },
  { key: "3ay", ad: "3 ayda bir", ziyaret: "3 ayda 1 ziyaret" },
];

export const siklikInfo = (key: Siklik) => SIKLIK.find((s) => s.key === key)!;

export const ZARARLILAR = ["Fare, sıçan", "Hamam böceği", "Sinek", "Güve", "Karınca"];

/** Yer adları tarafsızdır; kusur iddiası (ör. "kapı altı açık") kullanıcı yazarsa eklenir. */
export const GIRIS_YERLERI = [
  "Kapı altı", "Giderler", "Raf altları", "Tezgâh arkası", "Dolap altları", "Pencere", "Giriş kapısı", "Koli ve çuvallar", "Bina dibi",
];

export const ONLEMLER = [
  "Jel uygulama", "Kapı altının kapatılması", "Giderlere süzgeç", "Pencereye sineklik", "Kapaklı kap kullanımı", "Düzenli temizlik",
];

export const IS_ONERILERI = [
  "Kapı altına fırça takılması", "Giderlere süzgeç takılması", "Pencerelere sineklik takılması",
  "Açık gıdaların kapaklı kaplara alınması", "Kapaklı çöp konteyneri kullanılması",
];

export const BOLGE_ONERILERI = ["Dış çevre", "Çöp alanı", "Bahçe", "Çatı", "Bodrum", "Otopark"];

const SUGGESTIONS: Array<{ words: string[]; zararlilar: string[]; giris: string[] }> = [
  { words: ["kuru gıda", "kiler", "bakliyat"], zararlilar: ["Güve"], giris: ["Koli ve çuvallar"] },
  { words: ["çöp", "dış", "bahçe", "otopark", "bodrum"], zararlilar: ["Fare, sıçan"], giris: ["Bina dibi"] },
  { words: ["bulaşık"], zararlilar: ["Sinek", "Hamam böceği"], giris: ["Giderler"] },
  { words: ["mutfak", "üretim", "hamur"], zararlilar: ["Hamam böceği"], giris: ["Giderler", "Tezgâh arkası"] },
  { words: ["depo", "ambar", "soğuk"], zararlilar: ["Fare, sıçan"], giris: ["Kapı altı", "Raf altları"] },
  { words: ["soyunma"], zararlilar: ["Fare, sıçan"], giris: ["Dolap altları"] },
  { words: ["oturma", "salon", "kasa"], zararlilar: ["Sinek"], giris: ["Giriş kapısı"] },
  { words: ["wc", "tuvalet", "lavabo"], zararlilar: ["Hamam böceği"], giris: ["Giderler"] },
];

function suggestionFor(ad: string): { zararlilar: string[]; giris: string[] } {
  const name = `${ad.toLocaleLowerCase("tr")} `;
  return SUGGESTIONS.find((s) => s.words.some((w) => name.includes(w))) ?? { zararlilar: [], giris: [] };
}

export function emptyRisk(): PlanRisk {
  return { faaliyet: "", cevre: "", gecmis: "", zones: [], equipmentZones: {}, isler: [] };
}

export const riskOf = (plan: PlacementPlan): PlanRisk => plan.risk ?? emptyRisk();

export function updateRisk(plan: PlacementPlan, patch: Partial<PlanRisk>): PlacementPlan {
  return { ...plan, risk: { ...riskOf(plan), ...patch } };
}

export function riskLevel(puan: number): RiskLevel {
  return puan >= 6 ? "yuksek" : puan >= 3 ? "orta" : "dusuk";
}

export type ZoneView = {
  id: string;
  ad: string;
  /** Elle eklendi (krokide yazısı yok). */
  manual: boolean;
  zararlilar: string[];
  giris: string[];
  /** Ekipmandan ayrı, elle seçilen önlemler. */
  onlemler: string[];
  olasilik?: Score;
  sonuc?: Score;
  puan?: number;
  seviye?: RiskLevel;
  siklik?: Siklik;
  equipment: ZoneEquipment[];
};

export type ZoneEquipment = { key: string; item: PlanEquipment };

const TYPE_ORDER = EQUIPMENT.map((e) => e.type);

function sortEquipment(list: ZoneEquipment[]): ZoneEquipment[] {
  return list.sort((a, b) => TYPE_ORDER.indexOf(a.item.type) - TYPE_ORDER.indexOf(b.item.type) || a.item.no - b.item.no);
}

type ZoneBase = { id: string; ad: string; manual: boolean; saved?: RiskZone };

/** Krokideki yazılar (çizim sırasıyla), ardından elle eklenenler. */
function zoneBases(plan: PlacementPlan): ZoneBase[] {
  const saved = new Map(riskOf(plan).zones.map((z) => [z.id, z]));
  const fromLabels = plan.sections.flatMap((s) =>
    s.drawing.labels.map((l) => {
      const id = `${s.id}/${l.id}`;
      return { id, ad: l.text, manual: false, saved: saved.get(id) };
    })
  );
  const manual = riskOf(plan).zones.filter((z) => z.ad !== undefined).map((z) => ({ id: z.id, ad: z.ad!, manual: true, saved: z }));
  return [...fromLabels, ...manual];
}

/** Tabloda gösterilecek bölgeler ve hiçbir bölgeye düşmeyen ekipmanlar. */
export function zoneViews(plan: PlacementPlan): { zones: ZoneView[]; unassigned: ZoneEquipment[]; hidden: ZoneBase[] } {
  const bases = zoneBases(plan);
  const shown = bases.filter((b) => !b.saved?.hidden);
  const shownIds = new Set(shown.map((b) => b.id));
  const manualZone = riskOf(plan).equipmentZones;

  const byZone = new Map<string, ZoneEquipment[]>();
  const unassigned: ZoneEquipment[] = [];
  for (const s of plan.sections) {
    const hiddenLabels = new Set(s.drawing.labels.filter((l) => !shownIds.has(`${s.id}/${l.id}`)).map((l) => l.id));
    const auto = equipmentLabels(s.drawing, hiddenLabels);
    for (const item of s.drawing.equipment) {
      const key = `${s.id}/${item.id}`;
      const chosen = manualZone[key];
      const zone = chosen && shownIds.has(chosen) ? chosen : auto[item.id] ? `${s.id}/${auto[item.id]}` : undefined;
      if (zone) byZone.set(zone, [...(byZone.get(zone) ?? []), { key, item }]);
      else unassigned.push({ key, item });
    }
  }

  const zones = shown.map(({ id, ad, manual, saved }): ZoneView => {
    const suggested = suggestionFor(ad);
    const puan = saved?.olasilik && saved.sonuc ? saved.olasilik * saved.sonuc : undefined;
    const seviye = puan ? riskLevel(puan) : undefined;
    return {
      id,
      ad,
      manual,
      zararlilar: saved?.zararlilar ?? suggested.zararlilar,
      giris: saved?.giris ?? suggested.giris,
      onlemler: saved?.onlemler ?? [],
      olasilik: saved?.olasilik,
      sonuc: saved?.sonuc,
      puan,
      seviye,
      siklik: saved?.siklik ?? (seviye ? (seviye === "yuksek" ? "15gun" : "aylik") : undefined),
      equipment: sortEquipment(byZone.get(id) ?? []),
    };
  });
  return { zones, unassigned: sortEquipment(unassigned), hidden: bases.filter((b) => b.saved?.hidden) };
}

/**
 * Bölgeyi değiştirir. İlk dokunuşta önerilen zararlı ve giriş yerleri de
 * kaydedilir; yazı sonradan değişse de kullanıcının gördüğü değerler kalır.
 */
export function updateZone(plan: PlacementPlan, id: string, patch: Partial<Omit<RiskZone, "id">>): PlacementPlan {
  const risk = riskOf(plan);
  const base = zoneBases(plan).find((b) => b.id === id);
  if (!base) return plan;
  const next: RiskZone = { ...suggestionSeed(base), ...base.saved, ...patch, id };
  const zones = risk.zones.some((z) => z.id === id) ? risk.zones.map((z) => (z.id === id ? next : z)) : [...risk.zones, next];
  return updateRisk(plan, { zones });
}

function suggestionSeed(base: ZoneBase) {
  const { zararlilar, giris } = suggestionFor(base.ad);
  return { zararlilar, giris };
}

export function addZone(plan: PlacementPlan, id: string, ad: string): PlacementPlan {
  const value = ad.trim();
  return value ? updateRisk(plan, { zones: [...riskOf(plan).zones, { id, ad: value }] }) : plan;
}

/** Krokideki yazının bölgesi gizlenir (geri getirilebilir), elle eklenen silinir. */
export function removeZone(plan: PlacementPlan, id: string): PlacementPlan {
  const risk = riskOf(plan);
  const isManual = risk.zones.some((z) => z.id === id && z.ad !== undefined);
  if (!isManual) return updateZone(plan, id, { hidden: true });
  return updateRisk(plan, {
    zones: risk.zones.filter((z) => z.id !== id),
    equipmentZones: Object.fromEntries(Object.entries(risk.equipmentZones).filter(([, zone]) => zone !== id)),
  });
}

export function assignEquipment(plan: PlacementPlan, keys: string[], zoneId: string): PlacementPlan {
  const equipmentZones = { ...riskOf(plan).equipmentZones };
  for (const key of keys) equipmentZones[key] = zoneId;
  return updateRisk(plan, { equipmentZones });
}

/** "Canlı yakalama istasyonu, kapı altının kapatılması": ekipman adları kendiliğinden gelir. */
export function onlemText(zone: ZoneView): string {
  const devices = EQUIPMENT.filter((e) => zone.equipment.some((x) => x.item.type === e.type)).map(
    // "Böcek Monitörü" cümle içinde "böcek monitörü" olur.
    (e) => e.ad.charAt(0) + e.ad.slice(1).toLocaleLowerCase("tr")
  );
  return sentence([...devices, ...zone.onlemler]);
}

/** Seçenekleri tek cümle gibi yazar; ilk harf dışında büyük harf kalmaz. */
export function sentence(parts: string[]): string {
  return parts
    .map((p, i) => {
      const first = p.charAt(0);
      // "WC kapısı" gibi kısaltmalar bozulmasın.
      const keep = p.charAt(1) !== "" && p.charAt(1) === p.charAt(1).toLocaleUpperCase("tr") && p.charAt(1) !== p.charAt(1).toLocaleLowerCase("tr");
      return (i === 0 || keep ? first : first.toLocaleLowerCase("tr")) + p.slice(1);
    })
    .join(", ");
}

/** Planın ziyaret sıklığı: en sık kontrol edilen bölgeninki. */
export function programOf(zones: ZoneView[]): Siklik | undefined {
  return SIKLIK.find((s) => zones.some((z) => z.siklik === s.key))?.key;
}

export const riskStarted = (zones: ZoneView[]): boolean => zones.some((z) => z.olasilik || z.sonuc);

/** Risk analizi basılmadan önce tamamlanması gerekenler. */
export function missingItems(plan: PlacementPlan): string[] {
  const { zones, unassigned } = zoneViews(plan);
  if (!zones.length) return ["Tabloda bölge yok"];
  const list = zones.flatMap((z) => {
    const eksik = [z.puan ? "" : "puan verilmedi", z.zararlilar.length ? "" : "zararlı seçilmedi"].filter(Boolean);
    return eksik.length ? [`${z.ad}: ${eksik.join(", ")}`] : [];
  });
  if (unassigned.length) list.push(`Bölgesi belli olmayan ekipman: ${unassigned.map((e) => equipmentCode(e.item)).join(", ")}`);
  return list;
}

export function equipmentCounts(plan: PlacementPlan): Array<{ type: PlanEquipment["type"]; ad: string; adet: number }> {
  const all = plan.sections.flatMap((s) => s.drawing.equipment);
  return EQUIPMENT.map((e) => ({ type: e.type, ad: equipmentInfo(e.type).ad, adet: all.filter((x) => x.type === e.type).length }));
}

/** Hazır seçenekler ve önceki planlarda elle yazılmış olanlar. */
export function usedOptions(plans: PlacementPlan[], field: "zararlilar" | "giris" | "onlemler" | "isler", base: string[]): string[] {
  const used = plans.flatMap((p) =>
    field === "isler" ? riskOf(p).isler.map((t) => t.is) : riskOf(p).zones.flatMap((z) => z[field] ?? [])
  );
  return Array.from(new Set([...base, ...used]));
}
