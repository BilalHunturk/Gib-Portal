import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import type { FirmInvoice } from "../firm.types";
import { getFirm, initFirmTables, saveDetail, saveWeek, updateFirm } from "../firmDb";

const week = { start: "2026-10-05", end: "2026-10-11" };
const invoices: FirmInvoice[] = Array.from({ length: 32 }, (_, n) => ({
  ettn: `e${n}`, belgeNo: `${n}`, firmId: `vkn:${n}`, ad: `F${n}`, vknTckn: `${n}`, tarih: "2026-10-06", tutar: "1", sayilir: true,
}));

beforeEach(async () => {
  mockDb = openTestDb();
  await initFirmTables();
  await mockDb.execAsync("CREATE TABLE forms (id INTEGER)");
});

it("aktarım yazarken başka ekranın kaydı kilitlenmez", async () => {
  let done = false;
  const importing = saveWeek(week, invoices, true).then(() => (done = true));
  let during = 0;
  while (!done) {
    await mockDb.runAsync("INSERT INTO forms (id) VALUES (?)", during);
    during += 1;
  }
  await importing;
  expect(during).toBeGreaterThan(10);
});

it("aktarım yazarken elle yazılan telefon ve ad kaybolmaz", async () => {
  await saveWeek(week, invoices, true);
  await Promise.all([
    saveWeek(week, invoices, true),
    updateFirm("vkn:20", { ad: "Elle", telefon: "0532" }),
    saveDetail("vkn:20", "e20", { type: "corporate", tel: "0999" } as any),
  ]);
  expect((await getFirm("vkn:20"))!.firm).toMatchObject({ ad: "Elle", telefon: "0532" });
});
