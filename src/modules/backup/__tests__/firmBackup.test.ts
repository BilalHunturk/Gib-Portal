import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import type { FirmInvoice } from "../../firms/firm.types";
import { listFirms, saveAddress, saveDetail, saveWeek, updateFirm } from "../../firms/firmDb";

const ID = "vkn:1234567890";
const inv: FirmInvoice = { ettn: "a", belgeNo: "a", firmId: ID, ad: "ABC", vknTckn: "1234567890", tarih: "2026-10-06", tutar: "1", sayilir: true };
const week = { start: "2026-10-05", end: "2026-10-11" };

/** Yeni telefon: boş veritabanı ve modüllerin tablo hazırlığı baştan. */
function freshPhone() {
  mockDb = openTestDb();
  let store!: typeof import("../backupStore");
  jest.isolateModules(() => {
    store = require("../backupStore");
  });
  return store;
}

it("firmalar yedeğe girer, geri gelir, taramayla çoğalmaz, elle yazılan kalır", async () => {
  const oldPhone = freshPhone();
  await oldPhone.ensureBackupTables();
  await saveWeek(week, [inv], true);
  await saveDetail(ID, "a", { type: "corporate", adres: "Lise 1", mahalleSemtIlce: "Atakum", sehir: "Samsun" } as any);
  await updateFirm(ID, { telefon: "0532" });
  const tables = await oldPhone.dumpAppData();
  expect(Object.keys(tables)).toEqual(expect.arrayContaining(["firms", "firm_addresses"]));
  expect(JSON.stringify(Object.keys(tables))).not.toMatch(/firm_invoices|firm_scan_weeks/);

  const newPhone = freshPhone();
  await newPhone.restoreAppData({ v: 1, savedAt: "", tables });
  await saveWeek(week, [inv], true);
  const firms = await listFirms();
  expect(firms).toHaveLength(1);
  expect(firms[0]).toMatchObject({ firm: { telefon: "0532", ayrintiDurumu: "tamam" }, addresses: [{ ilce: "Atakum", ana: true }] });
});

it("geri yükleme telefondaki firmayı ezmez", async () => {
  const store = freshPhone();
  await store.ensureBackupTables();
  await saveWeek(week, [inv], true);
  const tables = await store.dumpAppData();
  await updateFirm(ID, { ad: "Telefondaki" });
  await store.restoreAppData({ v: 1, savedAt: "", tables });
  expect((await listFirms())[0].firm.ad).toBe("Telefondaki");
});

it("firma tablosu olmayan eski yedek açılır", async () => {
  const store = freshPhone();
  await store.restoreAppData({ v: 1, savedAt: "", tables: { app_settings: [{ key: "x", json: "{}" }] } });
  expect(await listFirms()).toEqual([]);
});

it("yeni telefonda önce aktarım, sonra yedek: elle yazılanlar geri gelir", async () => {
  const oldPhone = freshPhone();
  await oldPhone.ensureBackupTables();
  const detail = { type: "corporate", adres: "Lise 1", mahalleSemtIlce: "Atakum", sehir: "Samsun" } as any;
  await saveWeek(week, [inv], true);
  await saveDetail(ID, "a", detail);
  await updateFirm(ID, { telefon: "0532" });
  await saveAddress({ ...(await listFirms())[0].addresses[0], adres: "Lise 1 Kat 2", kaynak: "elle" });
  const tables = await oldPhone.dumpAppData();

  const newPhone = freshPhone();
  await newPhone.ensureBackupTables();
  await saveWeek(week, [{ ...inv, ad: "ABC Yeni" }], true);
  await saveDetail(ID, "a", detail);
  await newPhone.restoreAppData({ v: 1, savedAt: "", tables });
  expect((await listFirms())[0]).toMatchObject({
    firm: { ad: "ABC Yeni", telefon: "0532", elleAlanlar: ["telefon"] },
    addresses: [{ adres: "Lise 1 Kat 2", kaynak: "elle" }],
  });

  await updateFirm(ID, { telefon: "0555" });
  await newPhone.restoreAppData({ v: 1, savedAt: "", tables });
  expect((await listFirms())[0].firm.telefon).toBe("0555");
});
