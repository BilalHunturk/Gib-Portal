import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
const mockListForms = jest.fn(async () => []);
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha" },
  digestStringAsync: async (_alg: string, text: string) => `${text.length}`,
  randomUUID: () => "telefon-1",
}));
jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "c/", writeAsStringAsync: async () => undefined, deleteAsync: async () => undefined,
}));
jest.mock("../../treatment/formPdf", () => ({}));
jest.mock("../driveAuth", () => ({}));
jest.mock("../driveApi", () => ({
  DriveError: class extends Error {},
  createDriveApi: () => new Proxy({}, { get: () => async () => "kimlik" }),
}));
jest.mock("../../treatment/treatmentDb", () => ({
  ...jest.requireActual("../../treatment/treatmentDb"),
  listForms: () => mockListForms(),
}));

import { saveWeek } from "../../firms/firmDb";
import { setSetting } from "../../treatment/treatmentDb";
import { ensureBackupTables, getDriveMeta, updateDriveMeta } from "../backupStore";
import { requestBackup, runBackup } from "../driveBackup";

/** Yedek veriye baktı mı? */
async function checked(): Promise<boolean> {
  mockListForms.mockClear();
  requestBackup();
  await new Promise((r) => setTimeout(r, 100));
  return mockListForms.mock.calls.length > 0;
}

it("bir şey değişmediyse yeniden bakmaz; her yeni kayıtta bakar", async () => {
  mockDb = openTestDb();
  await ensureBackupTables();
  await updateDriveMeta({ email: "a@example.com" });
  await setSetting("x", 1);
  await runBackup(); // yükler
  await runBackup(); // yüklenecek bir şey kalmadığını görür
  expect((await getDriveMeta()).lastError).toBeUndefined();
  expect(await checked()).toBe(false);

  await setSetting("x", 2);
  expect(await checked()).toBe(true);
  await runBackup();
  expect(await checked()).toBe(false);

  // Firma aktarımı ayrı bağlantıdan yazar.
  await saveWeek({ start: "2026-10-05", end: "2026-10-11" }, [{
    ettn: "a", belgeNo: "a", firmId: "vkn:1234567890", ad: "ABC", vknTckn: "1234567890", tarih: "2026-10-06", tutar: "1", sayilir: true,
  }], true);
  expect(await checked()).toBe(true);
});
