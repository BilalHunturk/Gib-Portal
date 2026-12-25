import type { PlacementPlan } from "../plan.types";

const mockNumbers: string[] = [];
const mockFiles = new Set<string>();
const mockPrint = jest.fn();

jest.mock("../../../storage/database", () => ({
  initDatabase: jest.fn(),
  getDatabase: () => ({
    getAllAsync: async () => mockNumbers.map((no) => ({ no })),
    runAsync: async (_sql: string, no: string) => mockNumbers.push(no),
  }),
}));
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "doc/",
  getInfoAsync: async (uri: string) => ({ exists: mockFiles.has(uri) }),
  makeDirectoryAsync: async () => undefined,
  moveAsync: async ({ to }: { to: string }) => mockFiles.add(to),
  deleteAsync: async () => undefined,
}));
jest.mock("expo-print", () => ({ printToFileAsync: (options: unknown) => mockPrint(options) }));

import { SAMPLE_FIRM } from "../../../testing/sampleFirm";
import { createPlan } from "../planDb";
import { contentKey, nextReviewDate, toIsoDate, validYetkili } from "../planDocument";
import { addEquipment, addLabel, emptyDrawing, finishChain, tapWall } from "../planDrawing";
import { buildPlanHtml } from "../planHtml";
import { createPlanPdf, prepareBelge } from "../planPdf";
import { updateRisk, updateZone, zoneViews } from "../planRisk";
import { EQUIPMENT } from "../plan.types";
import { EQUIPMENT_ICON, iconTransform, labelLines } from "../planShapes";

const day = (iso: string) => new Date(`${iso}T09:00:00`);
const IMZA = "data:image/png;base64,QUJD";
const firm = { ...SAMPLE_FIRM, ekipSorumlusuImzaPng: IMZA };

function samplePlan(): PlacementPlan {
  let d = emptyDrawing();
  for (const [x, y] of [[0, 0], [400, 0], [400, 200], [0, 200]]) d = tapWall(d, { x, y }, 12);
  d = addLabel(finishChain(d), { x: 100, y: 100 }, "Depo <1>");
  d = addEquipment(d, "canli", { x: 50, y: 50 }, d.equipment);
  const plan = createPlan("p", "A & B Lokantası", day("2026-12-20"));
  return { ...plan, sections: [{ ...plan.sections[0], drawing: d }] };
}
const score = (plan: PlacementPlan, sonuc: 1 | 2 | 3) =>
  updateZone(plan, zoneViews(plan).zones[0].id, { olasilik: 3, sonuc });

beforeEach(() => {
  mockNumbers.length = 0;
  mockFiles.clear();
  mockPrint.mockReset().mockResolvedValue({ uri: "tmp.pdf" });
});

describe("belge no ve tarihler", () => {
  it("numara bir kez verilir; yalnızca içerik değişince yenileme tarihi yazılır", async () => {
    mockNumbers.push("RA-2026-0007"); // silinmiş bir planın numarası
    let plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    expect(plan.belge).toMatchObject({ no: "RA-2026-0008", tarih: "2026-12-20" });
    expect(await prepareBelge(plan, day("2027-01-05"))).toBe(plan);
    plan = await prepareBelge(score(plan, 1), day("2027-01-05"));
    expect(plan.belge).toMatchObject({ no: "RA-2026-0008", tarih: "2026-12-20", yenileme: "2027-01-05" });
    expect(mockNumbers).toHaveLength(2);
  });

  it("aynı gün yapılan düzeltme yenileme sayılmaz", async () => {
    const plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    const next = await prepareBelge(score(plan, 1), day("2026-12-20"));
    expect(next.belge!.yenileme).toBeUndefined();
    expect(next.belge!.key).not.toBe(plan.belge!.key);
  });

  it("gözden geçirme bir yıl sonrası, elle seçilirse o", async () => {
    const plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    expect(nextReviewDate(plan, "2026-12-20")).toBe("2027-12-20");
    expect(nextReviewDate(updateRisk(plan, { sonrakiGozden: "2027-06-01" }), "2026-12-20")).toBe("2027-06-01");
    expect(toIsoDate(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  });
});

describe("imzalar", () => {
  it("işletme imzası içerik değişince düşer, değişiklik geri alınınca döner", () => {
    const base = score(samplePlan(), 2);
    const signed: PlacementPlan = { ...base, yetkili: { ad: "Ayşe Kaya", imzaPng: IMZA, key: contentKey(base) } };
    expect(validYetkili(signed)?.ad).toBe("Ayşe Kaya");
    expect(validYetkili(score(signed, 3))).toBeUndefined();
    expect(validYetkili(score(score(signed, 3), 2))?.ad).toBe("Ayşe Kaya");
  });

  it("ekip sorumlusunun imzası başka adın altına basılmaz", async () => {
    const plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    expect(buildPlanHtml(plan, plan.belge!, firm, "kroki")).toContain(IMZA);
    expect(buildPlanHtml({ ...plan, hazirlayan: "Başka Biri" }, plan.belge!, firm, "kroki")).not.toContain(IMZA);
  });
});

describe("PDF", () => {
  it("tam belgede risk ve kroki, kısa belgede yalnızca kroki bulunur; metin kaçışlanır", async () => {
    const plan = await prepareBelge(score(samplePlan(), 2), day("2026-12-20"));
    const tam = buildPlanHtml(plan, plan.belge!, firm, "tam");
    for (const text of [
      "ZARARLI RİSK ANALİZİ", "6 Yüksek", "15 günde bir", "Ayda 2 ziyaret", "Toplam 1 ekipman", "YERLEŞİM PLANI",
      "1 Adet/Piece", "Depo &lt;1&gt;", "A &amp; B Lokantası", "20.12.2027",
    ]) {
      expect(tam).toContain(text);
    }
    expect(tam).not.toContain("Depo <1>");
    expect(tam).not.toMatch(/undefined|NaN/);
    expect(buildPlanHtml(plan, plan.belge!, firm, "kroki")).not.toContain("RİSK ANALİZİ");
  });

  it("her ekipmanın kendi rengindeki dairede ayrı bir hayvan çizimi vardır", async () => {
    const plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    const html = buildPlanHtml(plan, plan.belge!, firm, "kroki");
    for (const { type, renk } of EQUIPMENT) {
      expect(html).toContain(`<circle cx="12" cy="12" r="12" fill="${renk}"/>`);
      expect(html).toContain(EQUIPMENT_ICON[type][0].d);
    }
    expect(new Set(EQUIPMENT.map((x) => EQUIPMENT_ICON[x.type][0].d)).size).toBe(EQUIPMENT.length);
    expect(iconTransform(100, 50, 16)).toBe("matrix(1 0 0 1 88 38)"); // kutunun ortası dairenin ortasında
  });

  it("duvara taşan yazı iki satıra bölünür, sığan bölünmez", () => {
    const d = samplePlan().sections[0].drawing;
    const label = (x: number, text: string) => ({ id: "l", x, y: 100, text });
    expect(labelLines(d, label(200, "Elektrik panosu"), 14)).toEqual(["Elektrik panosu"]);
    expect(labelLines(d, label(30, "Elektrik panosu"), 14)).toEqual(["Elektrik", "panosu"]);
    expect(labelLines(d, label(10, "Depo"), 14)).toEqual(["Depo"]);
  });

  it("aynı belge yeniden istenirse arşivdeki döner, değişince yeni dosya açılır", async () => {
    let plan = await prepareBelge(score(samplePlan(), 2), day("2026-12-20"));
    const first = await createPlanPdf(plan, firm, "tam", "1", day("2026-12-20"));
    expect(first.dosya).toBe("Risk-Analizi-RA-2026-0001-A_B_Lokantasi-2026-12-20.pdf");
    plan = { ...plan, pdfs: [first] };
    expect(await createPlanPdf(plan, firm, "tam", "2", day("2026-12-21"))).toBe(first);
    expect(mockPrint).toHaveBeenCalledTimes(1);
    plan = await prepareBelge(score(plan, 3), day("2026-12-20"));
    expect((await createPlanPdf(plan, firm, "tam", "3", day("2026-12-20"))).dosya).toMatch(/-2\.pdf$/);
  });

  it("arşivdeki dosya kaybolduysa yeniden üretilir", async () => {
    const plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    const first = await createPlanPdf(plan, firm, "kroki", "1", day("2026-12-20"));
    mockFiles.clear();
    expect((await createPlanPdf({ ...plan, pdfs: [first] }, firm, "kroki", "2", day("2026-12-20"))).id).toBe("2");
  });

  it("üretim yarıda kalırsa numara planda kalır, ikinci denemede yenisi harcanmaz", async () => {
    const plan = await prepareBelge(samplePlan(), day("2026-12-20"));
    mockPrint.mockRejectedValue(new Error("yazıcı yok"));
    await expect(createPlanPdf(plan, firm, "kroki", "1", day("2026-12-20"))).rejects.toThrow("yazıcı yok");
    expect(await prepareBelge(plan, day("2026-12-20"))).toBe(plan);
    expect(mockNumbers).toEqual(["RA-2026-0001"]);
  });
});

it("firmanın logosu her sayfanın başında görünür, yoksa yalnız adı", async () => {
  const plan = await prepareBelge(score(samplePlan(), 2), day("2026-12-20"));
  const html = buildPlanHtml(plan, plan.belge!, { ...SAMPLE_FIRM, logoPng: "data:image/png;base64,LOGO" }, "tam");
  expect(html.match(/<img class="logo" src="data:image\/png;base64,LOGO"/g)).toHaveLength(2);
  expect(buildPlanHtml(plan, plan.belge!, SAMPLE_FIRM, "tam")).not.toContain("<img");
});
