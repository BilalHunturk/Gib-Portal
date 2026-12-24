import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import { EMPTY_PROFILE } from "../defaultProfile";
import { prepareSetup, skipSetup } from "../setup";
import { getFirmProfile, initTreatmentTables, saveBiocide, saveFirmProfile } from "../treatmentDb";

const biocide = { id: "b", ticariAd: "X", ruhsatTarihi: "", ruhsatSayisi: "", aktifMadde: "", antidot: "", ambalajMiktari: "" };

beforeEach(async () => {
  mockDb = openTestDb();
  await mockDb.runAsync(`CREATE TABLE buyers (id TEXT)`);
  await initTreatmentTables();
});

it("yeni kurulum boş gelir ve firma bilgisi ister", async () => {
  expect(await prepareSetup()).toEqual({ needsSetup: true });
  expect(await getFirmProfile()).toEqual(EMPTY_PROFILE);
});

it("eski kaydı olan telefona da hazır firma bilgisi yazılmaz, firma sorulur", async () => {
  await saveBiocide(biocide);
  await mockDb.runAsync(`INSERT INTO buyers (id) VALUES ('1')`);
  expect(await prepareSetup()).toEqual({ needsSetup: true });
  expect(await getFirmProfile()).toEqual(EMPTY_PROFILE);
});

it("kaydedilmiş firma bilgisi değişmez", async () => {
  await saveBiocide(biocide);
  await saveFirmProfile({ ...EMPTY_PROFILE, firmaAdi: "Benim Firmam" });
  expect(await prepareSetup()).toEqual({ needsSetup: false });
  expect((await getFirmProfile()).firmaAdi).toBe("Benim Firmam");
});

it("kurulumu atlayan yeni firmaya sonradan başkasının bilgileri yazılmaz", async () => {
  await prepareSetup();
  await skipSetup();
  await saveBiocide(biocide);
  expect(await prepareSetup()).toEqual({ needsSetup: false });
  expect((await getFirmProfile()).firmaAdi).toBe("");
});
