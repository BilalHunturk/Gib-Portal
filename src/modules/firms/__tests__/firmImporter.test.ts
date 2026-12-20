import { openTestDb } from "../../../testing/sqliteTestDb";
import { parseGibDocument } from "../../../models/gibDocument";
import { GibSessionExpiredError } from "../../../services/gib/gibErrors";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));
jest.mock("../../cancel/cancelRequestStore", () => ({ listCancelRequestEttns: async () => new Set(["iptal"]) }));

import { finishedWeeks, firmsWithoutDetail, initFirmTables, listFirms } from "../firmDb";
import { countMissingWeeks, getImportState, onImportFinished, startImport, stopImport } from "../firmImporter";

const TODAY = "2026-12-20";
const DETAIL = { vknTckn: "1", aliciUnvan: "A", bulvarcaddesokak: "Lise 1", mahalleSemtIlce: "Atakum", sehir: "Samsun" };
const row = (n: number, tarih = "18-12-2026") =>
  parseGibDocument({ ettn: `e${n}`, aliciVknTckn: String(1000000000 + n), aliciUnvanAdSoyad: `F${n}`, belgeTarihi: tarih, onayDurumu: "Onaylandı" });

/** Tek istek kuralını da denetleyen sahte GİB. */
function fakeGib(list: (start: string) => any, detail: (ettn: string) => any = () => DETAIL) {
  let active = 0;
  const once = async (fn: () => any) => {
    active += 1;
    if (active > 1) throw new Error("aynı anda iki istek");
    await Promise.resolve();
    active -= 1;
    return fn();
  };
  return {
    getIssuedDocuments: jest.fn((start: string, _end: string) => once(() => list(start))),
    getInvoiceDetails: jest.fn((ettn: string) => once(() => detail(ettn))),
  };
}

const waits: number[] = [];
const run = (gib: ReturnType<typeof fakeGib>) =>
  startImport(gib as any, { today: () => TODAY, wait: async (ms) => void waits.push(ms) });
const FIRST = "14/12/2026";

beforeEach(async () => {
  waits.length = 0;
  mockDb = openTestDb();
  await initFirmTables();
});

it("5 yılı tarar, sonra adresleri alır; ikinci çalıştırma yalnız son haftaları sorar", async () => {
  const gib = fakeGib((s) => (s === FIRST ? [row(1), row(2)] : []));
  await run(gib);
  expect(getImportState()).toMatchObject({ calisiyor: false, sonuc: "bitti", basarisizHafta: 0 });
  expect(gib.getIssuedDocuments.mock.calls[0]).toEqual([FIRST, "20/12/2026"]);
  expect(gib.getIssuedDocuments.mock.calls.length).toBeGreaterThanOrEqual(261);
  expect(gib.getInvoiceDetails).toHaveBeenCalledTimes(2);
  expect((await listFirms()).map((r) => r.addresses[0].ilce)).toEqual(["Atakum", "Atakum"]);
  expect(waits.every((w) => w >= 500)).toBe(true);
  expect(await countMissingWeeks(TODAY)).toBe(0);

  const again = fakeGib((s) => (s === FIRST ? [row(1), row(2)] : []));
  await run(again);
  expect(again.getIssuedDocuments.mock.calls.length).toBeLessThanOrEqual(6);
  expect(again.getInvoiceDetails).not.toHaveBeenCalled();
});

it("hatada 5 ve 30 saniye bekler, üçüncüde geçer; hafta sonra yeniden denenir", async () => {
  const bad = "04/05/2026";
  const gib = fakeGib((s) => { if (s === bad) throw new Error("x"); return []; });
  await run(gib);
  expect(waits.filter((w) => w > 500)).toEqual([5000, 30000]);
  expect(getImportState()).toMatchObject({ sonuc: "bitti", basarisizHafta: 1 });
  expect(await countMissingWeeks(TODAY)).toBe(1);
  const again = fakeGib(() => []);
  await run(again);
  expect(again.getIssuedDocuments.mock.calls.map((c) => c[0])).toContain(bad);
  expect(await countMissingWeeks(TODAY)).toBe(0);
});

it("art arda 4 hafta alınamazsa durur", async () => {
  const gib = fakeGib(() => { throw new Error("GİB kapalı"); });
  await run(gib);
  expect(getImportState()).toMatchObject({ sonuc: "gib-hatasi", mesaj: "GİB kapalı" });
  expect(gib.getIssuedDocuments).toHaveBeenCalledTimes(12);
  expect((await finishedWeeks()).size).toBe(0);
});

it("art arda 4 adres alınamazsa durur, firmalar sırada kalır", async () => {
  const gib = fakeGib((s) => (s === FIRST ? [1, 2, 3, 4, 5].map((n) => row(n)) : []), () => { throw new Error("x"); });
  await run(gib);
  expect(getImportState().sonuc).toBe("gib-hatasi");
  expect(gib.getInvoiceDetails).toHaveBeenCalledTimes(12);
  expect(await firmsWithoutDetail()).toHaveLength(5);
});

it("tek firmanın adresi gelmezse işaretlenir, diğerlerine geçilir", async () => {
  const gib = fakeGib((s) => (s === FIRST ? [row(1), row(2), row(3)] : []), (e) => {
    if (e === "e1") throw new Error("x");
    return e === "e2" ? null : DETAIL;
  });
  await run(gib);
  expect(getImportState().sonuc).toBe("bitti");
  expect((await listFirms()).map((r) => r.firm.ayrintiDurumu).sort()).toEqual(["alinamadi", "alinamadi", "tamam"]);
});

it("oturum düşerse hemen durur", async () => {
  const gib = fakeGib(() => { throw new GibSessionExpiredError("x"); });
  await run(gib);
  expect(getImportState().sonuc).toBe("oturum");
  expect(gib.getIssuedDocuments).toHaveBeenCalledTimes(1);
});

it("durdurulunca gelen cevap kaydedilmez, önceki haftalar kalır", async () => {
  let n = 0;
  const gib = fakeGib(() => { n += 1; if (n === 10) stopImport(); return [row(n, "18-12-2026")]; });
  await run(gib);
  expect(getImportState().sonuc).toBe("durduruldu");
  expect(gib.getIssuedDocuments).toHaveBeenCalledTimes(10);
  expect(await listFirms()).toHaveLength(9);
});

it("iki kez başlatmak tek aktarım çalıştırır", async () => {
  const gib = fakeGib(() => []);
  await Promise.all([run(gib), run(gib)]);
  const starts = gib.getIssuedDocuments.mock.calls.map((c) => c[0]);
  expect(new Set(starts).size).toBe(starts.length);
});

it("bu telefondan iptal talebi gönderilen fatura sayılmaz", async () => {
  const iptal = { ...row(7), ettn: "iptal" };
  await run(fakeGib((s) => (s === FIRST ? [iptal, row(8)] : [])));
  expect((await listFirms()).map((r) => r.firm.ad)).toEqual(["F8"]);
});

it("bitince haber verir, elle durdurulunca vermez", async () => {
  const done = jest.fn();
  const off = onImportFinished(done);
  await run(fakeGib(() => []));
  expect(done).toHaveBeenCalledTimes(1);
  await run(fakeGib(() => { stopImport(); return []; }));
  expect(done).toHaveBeenCalledTimes(1);
  off();
});
