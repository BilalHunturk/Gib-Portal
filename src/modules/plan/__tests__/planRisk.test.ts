import type { PlacementPlan, PlanDrawing } from "../plan.types";
import { createPlan } from "../planDb";
import { addEquipment, addLabel, emptyDrawing, finishChain, restoreDrawing, tapWall } from "../planDrawing";
import {
  addZone, assignEquipment, missingItems, onlemText, programOf, removeZone, riskLevel, sentence, updateZone, usedOptions, zoneViews,
} from "../planRisk";
import { equipmentLabels } from "../planRooms";

jest.mock("../../../storage/database", () => ({ initDatabase: jest.fn(), getDatabase: jest.fn() }));

const TOL = 12;
const draw = (d: PlanDrawing, ...points: [number, number][]) =>
  points.reduce((acc, [x, y]) => tapWall(acc, { x, y }, TOL), d);
const put = (d: PlanDrawing, type: "canli" | "bocek" | "sinek" | "kemirgen", x: number, y: number) => addEquipment(d, type, { x, y }, d.equipment);

/** 400x200 yapı, x=200'de iç duvar: solda Depo, sağda Mutfak. */
function twoRooms(): PlanDrawing {
  let d = finishChain(draw(emptyDrawing(), [0, 0], [400, 0], [400, 200], [0, 200]));
  d = finishChain(draw(d, [200, 0], [200, 200]));
  d = addLabel(d, { x: 100, y: 100 }, "Depo");
  return addLabel(d, { x: 300, y: 100 }, "Mutfak");
}
const planOf = (drawing: PlanDrawing): PlacementPlan => {
  const plan = createPlan("p", "Lokanta", new Date("2026-12-20T10:00:00Z"));
  return { ...plan, sections: [{ ...plan.sections[0], drawing }] };
};
const zone = (plan: PlacementPlan, ad: string) => zoneViews(plan).zones.find((z) => z.ad === ad)!;
const codes = (plan: PlacementPlan, ad: string) => zone(plan, ad).equipment.map((e) => `${e.item.type}${e.item.no}`);

describe("ekipmanın odası", () => {
  it("duvarın hangi yanındaysa o odaya yazılır, öbür yazı daha yakın olsa da", () => {
    let d = twoRooms();
    d = { ...d, labels: d.labels.map((l) => (l.text === "Depo" ? { ...l, x: 20, y: 20 } : { ...l, x: 220, y: 180 })) };
    const plan = planOf(put(put(d, "canli", 197, 180), "bocek", 203, 180));
    expect(codes(plan, "Depo")).toEqual(["canli1"]);
    expect(codes(plan, "Mutfak")).toEqual(["bocek1"]);
  });

  it("eğik duvar da ayırır", () => {
    let d = finishChain(draw(emptyDrawing(), [0, 0], [400, 0], [400, 200], [0, 200]));
    d = finishChain(draw(d, [0, 0], [400, 200]));
    d = addLabel(addLabel(d, { x: 300, y: 40 }, "Üst"), { x: 100, y: 160 }, "Alt");
    const plan = planOf(put(put(d, "canli", 210, 90), "canli", 190, 110));
    expect(codes(plan, "Üst")).toEqual(["canli1"]);
    expect(codes(plan, "Alt")).toEqual(["canli2"]);
  });

  it("açık alanda en yakın yazı alınır, dışarıdaki ekipman boşta kalır", () => {
    let d = finishChain(draw(emptyDrawing(), [0, 0], [400, 0], [400, 200], [0, 200]));
    d = addLabel(addLabel(d, { x: 50, y: 100 }, "Kasa"), { x: 350, y: 100 }, "Salon");
    const plan = planOf(put(put(d, "sinek", 330, 60), "kemirgen", 420, 100));
    expect(codes(plan, "Salon")).toEqual(["sinek1"]);
    expect(zoneViews(plan).unassigned.map((e) => e.item.type)).toEqual(["kemirgen"]);
  });

  it("dışarıya yazılmış bölge dıştaki ekipmanı alır", () => {
    const d = put(addLabel(twoRooms(), { x: 500, y: 100 }, "Dış çevre"), "kemirgen", -30, 100);
    expect(codes(planOf(d), "Dış çevre")).toEqual(["kemirgen1"]);
  });

  it("boş ve duvarsız çizimde hata vermez", () => {
    expect(equipmentLabels(emptyDrawing())).toEqual({});
    expect(codes(planOf(put(addLabel(emptyDrawing(), { x: 5, y: 5 }, "Depo"), "canli", 90, 90)), "Depo")).toEqual(["canli1"]);
  });

  it("çok geniş çizimde de çalışır", () => {
    let d = finishChain(draw(emptyDrawing(), [0, 0], [9000, 0], [9000, 4000], [0, 4000]));
    d = addLabel(d, { x: 300, y: 300 }, "Fabrika");
    expect(codes(planOf(put(d, "canli", 8900, 3900)), "Fabrika")).toEqual(["canli1"]);
  });
});

describe("bölgeler", () => {
  it("yazılardan gelir, zararlı önerilir ama puan önerilmez", () => {
    const depo = zone(planOf(twoRooms()), "Depo");
    expect(depo.zararlilar).toEqual(["Fare, sıçan"]);
    expect(depo.giris).toEqual(["Kapı altı", "Raf altları"]);
    expect([depo.olasilik, depo.sonuc, depo.puan, depo.siklik]).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("büyük harfle yazılan ad da tanınır", () => {
    const d = addLabel(emptyDrawing(), { x: 0, y: 0 }, "BULAŞIKHANE");
    expect(zone(planOf(d), "BULAŞIKHANE").zararlilar).toEqual(["Sinek", "Hamam böceği"]);
  });

  it("puan çarpımdır; sıklık puandan gelir, elle değiştirilirse kalır", () => {
    let plan = planOf(twoRooms());
    const id = zone(plan, "Depo").id;
    plan = updateZone(plan, id, { olasilik: 3 });
    expect(zone(plan, "Depo").puan).toBeUndefined();
    plan = updateZone(plan, id, { sonuc: 2 });
    expect(zone(plan, "Depo")).toMatchObject({ puan: 6, seviye: "yuksek", siklik: "15gun" });
    plan = updateZone(plan, id, { sonuc: 1 });
    expect(zone(plan, "Depo")).toMatchObject({ puan: 3, seviye: "orta", siklik: "aylik" });
    plan = updateZone(plan, id, { siklik: "haftalik" });
    plan = updateZone(plan, id, { sonuc: 3 });
    expect(zone(plan, "Depo").siklik).toBe("haftalik");
    expect([1, 2, 3, 4, 6, 9].map(riskLevel)).toEqual(["dusuk", "dusuk", "orta", "orta", "yuksek", "yuksek"]);
  });

  it("puan verilen bölgenin gördüğü öneriler, yazı değişince de kalır", () => {
    let plan = planOf(twoRooms());
    plan = updateZone(plan, zone(plan, "Depo").id, { olasilik: 1 });
    const d = plan.sections[0].drawing;
    plan = { ...plan, sections: [{ ...plan.sections[0], drawing: { ...d, labels: d.labels.map((l) => (l.text === "Depo" ? { ...l, text: "Arşiv" } : l)) } }] };
    expect(zone(plan, "Arşiv").zararlilar).toEqual(["Fare, sıçan"]);
  });

  it("geri alınan odanın puanı yeni yazılan odaya geçmez", () => {
    const before = twoRooms();
    const withOffice = addLabel(before, { x: 300, y: 20 }, "Arşiv");
    let plan = planOf(withOffice);
    plan = updateZone(plan, zone(plan, "Arşiv").id, { olasilik: 3, sonuc: 3 });
    const next = addLabel(restoreDrawing(before, withOffice), { x: 300, y: 20 }, "Ofis");
    plan = { ...plan, sections: [{ ...plan.sections[0], drawing: next }] };
    expect(zone(plan, "Ofis").puan).toBeUndefined();
  });

  it("çıkarılan bölgenin ekipmanı aynı odadaki öbür yazıya geçer, yoksa boşta kalır", () => {
    let plan = planOf(put(addLabel(twoRooms(), { x: 100, y: 180 }, "Elektrik panosu"), "canli", 100, 170));
    expect(codes(plan, "Elektrik panosu")).toEqual(["canli1"]);
    plan = removeZone(plan, zone(plan, "Elektrik panosu").id);
    expect(codes(plan, "Depo")).toEqual(["canli1"]);
    plan = removeZone(plan, zone(plan, "Depo").id);
    expect(zoneViews(plan).unassigned).toHaveLength(1);
    expect(zoneViews(plan).hidden.map((h) => h.ad)).toEqual(["Depo", "Elektrik panosu"]);
  });

  it("elle verilen bölge geçerlidir; o bölge silinince ekipman kendi odasına döner", () => {
    let plan = addZone(planOf(put(twoRooms(), "canli", 50, 50)), "m1", " Çöp alanı ");
    const key = zone(plan, "Depo").equipment[0].key;
    plan = assignEquipment(plan, [key], "m1");
    expect(codes(plan, "Çöp alanı")).toEqual(["canli1"]);
    plan = removeZone(plan, "m1");
    expect(codes(plan, "Depo")).toEqual(["canli1"]);
    expect(plan.risk!.equipmentZones).toEqual({});
  });
});

describe("tablo özeti", () => {
  it("önlem, ekipman adlarıyla başlar", () => {
    let plan = planOf(put(twoRooms(), "canli", 50, 50));
    plan = updateZone(plan, zone(plan, "Depo").id, { onlemler: ["Kapı altının kapatılması"] });
    expect(onlemText(zone(plan, "Depo"))).toBe("Canlı yakalama istasyonu, kapı altının kapatılması");
    expect(sentence(["Islak zemin", "WC kapısı", "Işık"])).toBe("Islak zemin, WC kapısı, ışık");
  });

  it("ziyaret sıklığı en sık kontrol edilen bölgeninkidir", () => {
    let plan = planOf(twoRooms());
    expect(programOf(zoneViews(plan).zones)).toBeUndefined();
    plan = updateZone(plan, zone(plan, "Depo").id, { olasilik: 1, sonuc: 1 });
    plan = updateZone(plan, zone(plan, "Mutfak").id, { olasilik: 2, sonuc: 3 });
    expect(programOf(zoneViews(plan).zones)).toBe("15gun");
  });

  it("eksikler tek tek söylenir", () => {
    let plan = planOf(put(addLabel(twoRooms(), { x: 300, y: 20 }, "Ofis"), "kemirgen", 500, 100));
    plan = updateZone(plan, zone(plan, "Depo").id, { olasilik: 1, sonuc: 1 });
    expect(missingItems(plan)).toEqual([
      "Mutfak: puan verilmedi",
      "Ofis: puan verilmedi, zararlı seçilmedi",
      "Bölgesi belli olmayan ekipman: K1",
    ]);
    expect(missingItems(planOf(emptyDrawing()))).toEqual(["Tabloda bölge yok"]);
  });

  it("önceki planda yazılan seçenek hatırlanır", () => {
    let plan = planOf(twoRooms());
    plan = updateZone(plan, zone(plan, "Depo").id, { giris: ["Asma tavan", "Kapı altı"] });
    expect(usedOptions([plan], "giris", ["Kapı altı"])).toEqual(["Kapı altı", "Asma tavan"]);
  });
});
