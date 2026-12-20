import { openTestDb } from "../../../testing/sqliteTestDb";
import type { SavedBuyer } from "../../buyers/buyer.types";
import type { FirmInvoice } from "../firm.types";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import {
  finishedWeeks, firmsWithoutDetail, getFirm, initFirmTables, listFirms, markDetailFailed,
  retryDetails, saveAddress, saveDetail, saveWeek, updateFirm,
} from "../firmDb";

const ID = "vkn:1234567890";
const inv = (ettn: string, tarih: string, over: Partial<FirmInvoice> = {}): FirmInvoice => ({
  ettn, belgeNo: ettn, firmId: ID, ad: "ABC", vknTckn: "1234567890", tarih, tutar: "1800", sayilir: true, ...over,
});
const week = (start: string) => ({ start, end: start });
const buyer = (over: Partial<SavedBuyer> = {}) =>
  ({ type: "corporate", aliciAdi: "", aliciSoyadi: "", vergiDairesi: "Gaziler", adres: "Lise Cad. 1", mahalleSemtIlce: "Atakum",
     sehir: "Samsun", tel: "", eposta: "", lastInvoiceJson: '{"lines":[]}', ...over }) as SavedBuyer;
const only = async () => (await listFirms())[0];

beforeEach(async () => {
  mockDb = openTestDb();
  await initFirmTables();
});

it("aynı fatura yeniden gelince sayı artmaz", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06")], true);
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06")], true);
  expect((await only()).firm).toMatchObject({ id: ID, faturaSayisi: 1, ilkFatura: "2026-10-06", sonFatura: "2026-10-06" });
});

it("iptal olan fatura sayıdan ve son tarihten düşer", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06"), inv("b", "2026-11-06")], true);
  await saveWeek(week("2026-10-05"), [inv("b", "2026-11-06", { sayilir: false })], true);
  expect((await only()).firm).toMatchObject({ faturaSayisi: 1, sonFatura: "2026-10-06" });
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06", { sayilir: false })], true);
  expect(await listFirms()).toEqual([]);
});

it("sayılmayan fatura firma oluşturmaz", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06", { sayilir: false })], true);
  expect(await listFirms()).toEqual([]);
});

it("ad en yeni faturadan gelir; elle yazılan ad kalır", async () => {
  await saveWeek(week("2026-11-02"), [inv("b", "2026-11-06", { ad: "Yeni Ad" })], true);
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06", { ad: "Eski Ad" })], true);
  expect((await only()).firm.ad).toBe("Yeni Ad");
  await updateFirm(ID, { ad: "Benim Adım" });
  await saveWeek(week("2026-12-07"), [inv("c", "2026-12-08", { ad: "Başka" })], true);
  expect((await only()).firm.ad).toBe("Benim Adım");
});

it("elle yazılan telefon ezilmez, boş e-posta dolar, boş gelen dolu olanı silmez", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06")], true);
  await updateFirm(ID, { telefon: "0532" });
  await saveDetail(ID, "a", buyer({ tel: "0999", eposta: "a@b.c" }));
  await saveDetail(ID, "a", buyer());
  expect((await only()).firm).toMatchObject({ telefon: "0532", eposta: "a@b.c", vergiDairesi: "Gaziler", ayrintiDurumu: "tamam" });
});

it("yazım farkı yeni adres olmaz, gerçek fark olur ve son faturadaki başa geçer", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06")], true);
  await saveDetail(ID, "a", buyer());
  await saveDetail(ID, "a", buyer({ adres: "LİSE  CAD. 1" }));
  expect((await only()).addresses).toHaveLength(1);
  await saveDetail(ID, "a", buyer({ adres: "Sanayi Sitesi 5", mahalleSemtIlce: "Tekkeköy" }));
  expect((await only()).addresses.map((a) => [a.ilce, a.ana])).toEqual([["Tekkeköy", true], ["Atakum", false]]);
  await saveDetail(ID, "a", buyer({ adres: "", mahalleSemtIlce: "", sehir: "" }));
  expect((await only()).addresses).toHaveLength(2);
});

it("elle düzeltilen adres yeniden taramada geri gelmez; elle eklenen şube ana adres olmaz", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06")], true);
  await saveDetail(ID, "a", buyer());
  const [first] = (await only()).addresses;
  await saveAddress({ ...first, adres: "Lise Cad. 1 Kat 2", kaynak: "elle" });
  await saveAddress({ id: "sube", firmId: ID, adres: "Şube", ilce: "Bafra", sehir: "Samsun", kaynak: "elle", ana: false });
  await saveDetail(ID, "a", buyer());
  expect((await only()).addresses.map((a) => a.adres)).toEqual(["Lise Cad. 1 Kat 2", "Şube"]);
});

it("ayrıntı sırası yeniden eskiye; yeni fatura gelince yeniden istenir", async () => {
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06"), inv("x", "2026-10-09", { firmId: "vkn:2", vknTckn: "2" })], true);
  expect((await firmsWithoutDetail()).map((t) => t.ettn)).toEqual(["x", "a"]);
  await saveDetail("vkn:2", "x", buyer());
  await markDetailFailed(ID, "a");
  expect(await firmsWithoutDetail()).toEqual([]);
  await saveWeek(week("2026-10-05"), [inv("a", "2026-10-06")], true);
  expect(await firmsWithoutDetail()).toEqual([]);
  await retryDetails(ID);
  expect(await firmsWithoutDetail()).toEqual([{ firmId: ID, ettn: "a" }]);
  await saveDetail(ID, "a", buyer());
  await saveWeek(week("2026-11-02"), [inv("b", "2026-11-03")], true);
  expect(await firmsWithoutDetail()).toEqual([{ firmId: ID, ettn: "b" }]);
});

it("yarım kalan hafta bitmiş sayılmaz", async () => {
  await saveWeek(week("2026-12-14"), [inv("a", "2026-12-15")], false);
  expect([...(await finishedWeeks())]).toEqual([]);
  await expect(
    saveWeek(week("2026-10-05"), [inv("b", "2026-10-06"), inv("c", "2026-10-06", { ad: undefined as any, firmId: null as any })], true)
  ).rejects.toThrow();
  expect([...(await finishedWeeks())]).toEqual([]);
  await saveWeek(week("2026-10-05"), [inv("b", "2026-10-06")], true);
  expect([...(await finishedWeeks())]).toEqual(["2026-10-05"]);
  expect((await getFirm(ID))!.firm.faturaSayisi).toBe(2);
});
