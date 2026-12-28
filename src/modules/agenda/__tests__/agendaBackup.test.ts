import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "id" }));

import { addManualFirm } from "../../firms/firmDb";
import { addVisit, prefsOf, removeVisit } from "../agendaActions";
import { commit, loadAgenda } from "../agendaDb";

function freshPhone() {
  mockDb = openTestDb();
  let store!: typeof import("../../backup/backupStore");
  jest.isolateModules(() => {
    store = require("../../backup/backupStore");
  });
  return store;
}

it("ajanda ve elle firma yeni telefona gelir; silinen ziyaret eski yedekten dönmez", async () => {
  const old = freshPhone();
  await old.ensureBackupTables();
  await addManualFirm({ ad: "Bakkal" }, "1");
  const firm = (await loadAgenda()).firms[0];
  await commit(addVisit(firm, { tarih: "2026-12-24" }, { id: "v", now: "2026-12-23T08:00:00Z" }));
  await commit({ prefs: [prefsOf(firm, { siklik: "15gun" }, "2026-12-23T08:00:00Z")] });
  const tables = await old.dumpAppData();

  const next = freshPhone();
  // Ziyaretler "teklif/risk analizi" sayısına karışmaz.
  expect(await next.restoreAppData({ v: 1, savedAt: "", tables })).toBe(0);
  const restored = await loadAgenda();
  expect(restored).toMatchObject({ firms: [{ id: "el:1", siklik: "15gun" }], visits: [{ id: "v", firmId: "el:1" }] });

  await commit(removeVisit(restored.visits[0], "2026-12-23T10:00:00Z"));
  await next.restoreAppData({ v: 1, savedAt: "", tables });
  expect((await loadAgenda()).visits).toEqual([]);
});
