/** Serbest nokta ya da bir duvarın üstündeki nokta (duvar taşınınca o da gelir). */
export type PlanNode =
  | { id: string; x: number; y: number; wallId?: undefined }
  | { id: string; wallId: string; /** Duvar boyunca yer, 0–1. */ t: number };

export type PlanWall = { id: string; a: string; b: string };
export type PlanDoor = { id: string; wallId: string; t: number };
export type PlanLabel = { id: string; x: number; y: number; text: string };

export type EquipmentType = "sinek" | "bocek" | "canli" | "kemirgen" | "guve";
export type PlanEquipment = { id: string; type: EquipmentType; no: number; x: number; y: number };

/** Şeklin bir noktası ve onu öncekine bağlayan duvar (ortak duvar kullanıldıysa yok). */
export type ChainPoint = { node: string; wall?: string };

export type PlanDrawing = {
  /** Yeni öğelere verilecek sıradaki kimlik. */
  seq: number;
  nodes: PlanNode[];
  walls: PlanWall[];
  doors: PlanDoor[];
  labels: PlanLabel[];
  equipment: PlanEquipment[];
  /** Henüz tamamlanmamış şeklin noktaları (sırayla). */
  chain: ChainPoint[];
  /** Şekil var olan bir köşeden/duvardan mı başladı? */
  chainAttached: boolean;
};

export type PlanSection = { id: string; ad: string; drawing: PlanDrawing };

export type PlacementPlan = {
  id: string;
  musteriAdi: string;
  createdAt: string;
  updatedAt: string;
  sections: PlanSection[];
  risk?: PlanRisk;
  /** Boşsa firma ayarlarındaki ekip sorumlusu. */
  hazirlayan?: string;
  /** İlk PDF'te verilir. */
  belge?: PlanBelge;
  yetkili?: PlanYetkili;
  /** Üretilmiş PDF'ler, eskiden yeniye. */
  pdfs?: PlanPdf[];
};

// ---- Risk analizi ----

export type Score = 1 | 2 | 3;
export type Siklik = "haftalik" | "15gun" | "aylik" | "2ay" | "3ay";

/** Bir bölge için kullanıcının girdikleri; dokunulmamış bölgenin kaydı yoktur. */
export type RiskZone = {
  /** Krokideki yazı için "bölüm/yazı", elle eklenende kendi kimliği. */
  id: string;
  /** Yalnızca elle eklenen bölgede. */
  ad?: string;
  hidden?: boolean;
  zararlilar?: string[];
  giris?: string[];
  onlemler?: string[];
  olasilik?: Score;
  sonuc?: Score;
  /** Puandan gelen sıklık değiştirildiyse. */
  siklik?: Siklik;
};

export type RiskTask = { id: string; is: string; /** YYYY-MM-DD */ sonTarih: string };

export type PlanRisk = {
  faaliyet: string;
  cevre: string;
  gecmis: string;
  zones: RiskZone[];
  /** Elle verilen bölge: "bölüm/ekipman" -> bölge kimliği. */
  equipmentZones: Record<string, string>;
  isler: RiskTask[];
  /** YYYY-MM-DD; boşsa belgeden bir yıl sonrası. */
  sonrakiGozden?: string;
};

// ---- Belge ----

/** Tarihler YYYY-MM-DD; `key` belgenin son içeriğidir (bkz. contentKey). */
export type PlanBelge = { no: string; tarih: string; yenileme?: string; key: string };
export type PlanYetkili = { ad: string; imzaPng: string; key: string };
export type PlanPdfKind = "tam" | "kroki";
export type PlanPdf = { id: string; kind: PlanPdfKind; tarih: string; dosya: string; hash: string; /** İşletme yetkilisi imzalı. */ imzali?: boolean };

/** Örnek belgedeki sıra, ad, harf ve renkler. */
export const EQUIPMENT: ReadonlyArray<{
  type: EquipmentType;
  ad: string;
  kisaAd: string;
  harf: string;
  renk: string;
}> = [
  { type: "sinek", ad: "Sinek Yakalama Cihazı", kisaAd: "Sinek", harf: "E", renk: "#d62839" },
  { type: "bocek", ad: "Böcek Monitörü", kisaAd: "Böcek", harf: "B", renk: "#5fa52f" },
  { type: "canli", ad: "Canlı Yakalama İstasyonu", kisaAd: "Canlı", harf: "C", renk: "#f28c1b" },
  { type: "kemirgen", ad: "Kilitli Kemirgen Monitörü", kisaAd: "Kemirgen", harf: "K", renk: "#2374c6" },
  { type: "guve", ad: "Güve Tuzağı", kisaAd: "Güve", harf: "G", renk: "#7446b8" },
];

export function equipmentInfo(type: EquipmentType) {
  return EQUIPMENT.find((e) => e.type === type)!;
}

export function equipmentCode(e: Pick<PlanEquipment, "type" | "no">): string {
  return `${equipmentInfo(e.type).harf}${e.no}`;
}

export const LABEL_SUGGESTIONS = [
  "Mutfak", "Depo", "Soğuk oda", "Bulaşıkhane", "Üretim alanı",
  "Soyunma odası", "WC", "Kasa", "Oturma alanı", "Elektrik panosu",
];
