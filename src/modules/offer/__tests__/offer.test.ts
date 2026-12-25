import { SAMPLE_FIRM } from "../../../testing/sampleFirm";
import { EMPTY_PROFILE } from "../../treatment/defaultProfile";
import { createPlan } from "../../plan/planDb";
import type { Offer } from "../offer.types";
import { buildOfferHtml } from "../offerHtml";
import { DEFAULT_OFFER_TEXT, addDays, applyPlan, createOffer, offerErrors, offerMessage, planFor, priceOf } from "../offerRules";

jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => ({}) }));

const base = createOffer("1", " Örnek Lokanta ", "İlkadım / Samsun", DEFAULT_OFFER_TEXT, new Date(2026, 11, 22, 10));
const full: Offer = {
  ...base, no: "TK-2026-0001", zararlilar: ["Fare, sıçan", "Sinek"], ucret: "3.000",
  ekipman: { kemirgen: 8, sinek: 4 }, ekipmanUcreti: "4.000",
};

it("yeni teklif 30 gün geçerli, 12 aylık ve %20 KDV'li başlar", () => {
  expect(base).toMatchObject({ musteriAdi: "Örnek Lokanta", tarih: "2026-12-22", gecerlilik: "2027-01-21", sureAy: "12", kdv: "20" });
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
});

it("aylık ücret, ekipman ve KDV toplanır", () => {
  expect(priceOf(full)).toMatchObject({ araToplam: 40000, kdv: 8000, toplam: 48000 });
  expect(priceOf({ ...full, ekipmanUcreti: "" })).toMatchObject({ araToplam: 36000, toplam: 43200 });
  expect(priceOf({ ...full, tur: "tek", ekipman: {}, ekipmanUcreti: "", ucret: "1.250,50" }).toplam).toBe(1500.6);
});

it("eksik ve hatalı alanları söyler", () => {
  expect(offerErrors(full)).toEqual([]);
  expect(offerErrors(base)).toEqual(["En az bir hedef zararlı seçin.", "Aylık ücreti yazın."]);
  expect(offerErrors({ ...full, ekipman: {} })).toEqual(["Ekipman ücreti var ama ekipman seçilmedi."]);
  expect(offerErrors({ ...full, sureAy: "1,5" })).toHaveLength(1);
  expect(offerErrors({ ...full, tur: "tek", sureAy: "" })).toEqual([]);
  expect(offerErrors({ ...full, gecerlilik: "2026-12-01" })).toHaveLength(1);
});

it("müşterinin risk analizinden ekipman, zararlı ve sıklık gelir", () => {
  const plan = createPlan("p", "ÖRNEK LOKANTA", new Date());
  plan.sections[0].drawing.equipment = [
    { id: "1", type: "kemirgen", no: 1, x: 0, y: 0 },
    { id: "2", type: "kemirgen", no: 2, x: 9, y: 9 },
  ];
  plan.risk = {
    faaliyet: "", cevre: "", gecmis: "", equipmentZones: {}, isler: [],
    zones: [{ id: "z", ad: "Depo", zararlilar: ["Güve"], olasilik: 3, sonuc: 3, siklik: "15gun" }],
  };
  expect(planFor([plan], base.musteriAdi)).toBe(plan);
  expect(planFor([plan], "Başka")).toBeUndefined();
  expect(applyPlan(base, plan)).toMatchObject({ ekipman: { kemirgen: 2 }, zararlilar: ["Güve"], siklik: "15gun" });
});

it("PDF teklifin bilgilerini basar, kullanıcı metnini kaçışlar", () => {
  const html = buildOfferHtml({ ...full, musteriAdi: "<b>A&B</b>" }, SAMPLE_FIRM);
  for (const t of ["&lt;b&gt;A&amp;B", "TK-2026-0001", "48.000,00 TL", "Kilitli Kemirgen Monitörü", "21.01.2027 tarihine kadar", "Ayda 1 ziyaret"]) {
    expect(html).toContain(t);
  }
  expect(html).not.toMatch(/ek-1|bakanlı|ruhsat|patent|onaylı/i);
  const tek = buildOfferHtml({ ...full, tur: "tek", ekipman: {}, ekipmanUcreti: "" }, SAMPLE_FIRM);
  expect(tek).toContain("Bir defalık");
  expect(tek).not.toContain("Hizmet süresi");
  expect(tek).not.toContain("Kurulacak ekipman");
});

it("mesajda tutar ve geçerlilik yazar", () => {
  expect(offerMessage(full, SAMPLE_FIRM, (d) => d)).toContain("48.000,00 TL (KDV dahil). Teklif 2027-01-21");
});

it("teklifte firmanın kendi logosu ve adı görünür, logosu yoksa yalnız adı", () => {
  const firm = { ...EMPTY_PROFILE, firmaAdi: "Temiz & Ev İlaçlama" };
  const plain = buildOfferHtml(full, firm);
  expect(plain).not.toContain("<img");
  expect(plain).toContain("Temiz &amp; Ev İlaçlama</b>");
  const logo = "data:image/png;base64,LOGO";
  expect(buildOfferHtml(full, { ...firm, logoPng: logo })).toContain(`src="${logo}" /><b class="">Temiz &amp; Ev İlaçlama</b>`);
});
