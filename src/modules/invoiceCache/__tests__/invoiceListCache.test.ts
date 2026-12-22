import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha" },
  digestStringAsync: async (_alg: string, text: string) => `özet(${text.length}${text.slice(-1)})`,
}));

import type { GibDocument } from "../../../models/gibDocument";
import { clearInvoiceListCache, readInvoiceListCache, writeInvoiceListCache } from "../invoiceListCache";

const docs = [{ ettn: "a", alici: "ABC" }] as GibDocument[];

beforeEach(() => {
  mockDb = openTestDb();
});

it("saklanan listeyi aynı hesap ve ay için geri verir", async () => {
  await writeInvoiceListCache("111", "2026-12", docs, new Date("2026-12-22T10:00:00Z"));
  expect(await readInvoiceListCache("111", "2026-12")).toEqual({ documents: docs, savedAt: "2026-12-22T10:00:00.000Z" });
});

it("başka hesapta, başka ayda ve çıkıştan sonra vermez", async () => {
  await writeInvoiceListCache("111", "2026-12", docs);
  expect(await readInvoiceListCache("222", "2026-12")).toBeNull();
  expect(await readInvoiceListCache("111", "2027-01")).toBeNull();
  await clearInvoiceListCache();
  expect(await readInvoiceListCache("111", "2026-12")).toBeNull();
});

it("oturum kapalıyken yazmaz", async () => {
  await writeInvoiceListCache("", "2026-12", docs);
  expect(await readInvoiceListCache("", "2026-12")).toBeNull();
});
