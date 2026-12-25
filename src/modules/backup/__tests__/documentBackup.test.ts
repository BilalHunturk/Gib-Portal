import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
/** Telefonun dosyaları ve Drive (telefon değişince Drive kalır). */
const mockPhone = new Map<string, string>();
const mockDrive = new Map<string, { name: string; parent: string; text: string; time: number }>();
let mockClock = 0;
let mockOffline = false;
let mockPhones = 0;

jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha" },
  digestStringAsync: async (_alg: string, text: string) => text,
  randomUUID: () => `tel${mockPhones}`,
}));
jest.mock("expo-print", () => ({}));
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "d/",
  cacheDirectory: "c/",
  makeDirectoryAsync: async () => undefined,
  getInfoAsync: async (uri: string) => ({ exists: mockPhone.has(uri) }),
  deleteAsync: async (uri: string) => void mockPhone.delete(uri),
}));
jest.mock("../../treatment/formPdf", () => ({}));
jest.mock("../driveAuth", () => ({ connectGoogle: async () => ({ email: "a@example.com" }) }));
jest.mock("../driveApi", () => {
  const add = async (name: string, parent: string) => {
    const id = `f${mockDrive.size + 1}`;
    mockDrive.set(id, { name, parent, text: "", time: 0 });
    return id;
  };
  const inFolder = (parent: string) => [...mockDrive].filter(([, f]) => f.parent === parent).map(([id, f]) => ({ id, name: f.name, modifiedTime: `${f.time}` }));
  return {
    DriveError: class extends Error {},
    createDriveApi: () => ({
      findFolder: async (name: string, parent: string) => inFolder(parent).find((f) => f.name === name)?.id ?? null,
      createFolder: add,
      createFile: add,
      listChildren: async (parent: string) => inFolder(parent),
      uploadText: async (id: string, text: string) => void Object.assign(mockDrive.get(id)!, { text, time: ++mockClock }),
      uploadLocalFile: async (id: string, uri: string) => void (mockDrive.get(id)!.text = mockPhone.get(uri)!),
      downloadText: async (id: string) => {
        if (mockOffline) throw new Error("İnternet yok");
        return mockDrive.get(id)!.text;
      },
      downloadToFile: async (id: string, uri: string) => void mockPhone.set(uri, mockDrive.get(id)!.text),
    }),
  };
});

/** Boş veritabanlı yeni telefon; modüllerin tablo hazırlığı da baştan yapılır. */
async function freshPhone() {
  mockDb = openTestDb();
  mockPhone.clear();
  mockPhones++;
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  const phone = {
    backup: require("../driveBackup") as typeof import("../driveBackup"),
    store: require("../backupStore") as typeof import("../backupStore"),
    plans: require("../../plan/planDb") as typeof import("../../plan/planDb"),
    offers: require("../../offer/offerDb") as typeof import("../../offer/offerDb"),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
  await phone.store.ensureBackupTables();
  await phone.store.updateDriveMeta({ email: "a@example.com" });
  return phone;
}

const offer = (id: string, updatedAt: string, musteriAdi = "Lokanta") => ({ id, no: "TK-2026-0001", musteriAdi, updatedAt }) as any;
const pdf = { id: "x", kind: "tam", tarih: "2026-12-22", dosya: "Risk-Analizi-RA-2026-0001.pdf", hash: "h" } as const;

beforeEach(() => mockDrive.clear());

it("teklif, risk analizi, PDF'i ve numaralar yeni telefona gelir", async () => {
  const old = await freshPhone();
  await old.offers.reserveOfferNo(2026);
  await old.offers.saveOffer(offer("t", "2026-12-22T10:00:00Z"));
  await old.plans.reservePlanNo(2026);
  await old.plans.savePlan({ ...old.plans.createPlan("p", "Depo", new Date()), pdfs: [pdf] });
  mockPhone.set("d/plans/p/Risk-Analizi-RA-2026-0001.pdf", "PDF içeriği");
  await old.backup.runBackup();

  const next = await freshPhone();
  expect(await next.backup.reconcile()).toMatchObject({ found: true, documents: 2 });
  expect((await next.offers.listOffers()).map((o) => o.musteriAdi)).toEqual(["Lokanta"]);
  expect((await next.plans.getPlan("p"))?.musteriAdi).toBe("Depo");
  expect(mockPhone.get("d/plans/p/Risk-Analizi-RA-2026-0001.pdf")).toBe("PDF içeriği");
  // Eski telefonda verilmiş numaralar yeniden verilmez.
  expect(await next.offers.reserveOfferNo(2026)).toBe("TK-2026-0002");
  expect(await next.plans.reservePlanNo(2026)).toBe("RA-2026-0002");

  // Yeni telefonun kendi dosyası bir kez oluşur; sonraki yedekler onu günceller.
  await next.backup.runBackup();
  const files = mockDrive.size;
  await next.offers.saveOffer(offer("u", "2026-12-23T10:00:00Z"));
  await next.backup.runBackup();
  expect(mockDrive.size).toBe(files);
});

it("geri yüklemede kaydın yenisi kalır", async () => {
  const old = await freshPhone();
  await old.offers.saveOffer(offer("a", "2026-12-20T10:00:00Z", "eski"));
  await old.offers.saveOffer(offer("b", "2026-12-22T10:00:00Z", "yeni"));
  await old.backup.runBackup();

  const next = await freshPhone();
  await next.offers.saveOffer(offer("a", "2026-12-21T10:00:00Z", "telefondaki"));
  await next.offers.saveOffer(offer("b", "2026-12-21T10:00:00Z", "telefondaki"));
  expect(await next.backup.reconcile()).toMatchObject({ documents: 1 });
  expect((await next.offers.getOffer("a"))?.musteriAdi).toBe("telefondaki");
  expect((await next.offers.getOffer("b"))?.musteriAdi).toBe("yeni");
});

it("aynı hesaba bağlı iki telefon birbirinin kayıtlarını ezmez", async () => {
  const a = await freshPhone();
  await a.offers.saveOffer(offer("a", "2026-12-20T10:00:00Z", "A telefonu"));
  await a.backup.runBackup();
  const b = await freshPhone();
  await b.offers.saveOffer(offer("b", "2026-12-21T10:00:00Z", "B telefonu"));
  await b.backup.runBackup();

  const next = await freshPhone();
  expect(await next.backup.reconcile()).toMatchObject({ documents: 2 });
  expect((await next.offers.listOffers()).map((o) => o.musteriAdi).sort()).toEqual(["A telefonu", "B telefonu"]);
});

it("ilk geri yükleme yarıda kalırsa tamamlanmadan yükleme yapılmaz", async () => {
  const old = await freshPhone();
  await old.offers.saveOffer(offer("a", "2026-12-20T10:00:00Z"));
  await old.backup.runBackup();
  const files = mockDrive.size;

  const next = await freshPhone();
  await next.backup.connectDrive();
  mockOffline = true;
  await expect(next.backup.reconcile()).rejects.toThrow("İnternet yok");
  await expect(next.backup.runBackup()).rejects.toThrow("İnternet yok");
  expect(mockDrive.size).toBe(files);

  mockOffline = false;
  await next.backup.runBackup();
  expect((await next.offers.listOffers()).map((o) => o.id)).toEqual(["a"]);
  expect((await next.store.getDriveMeta()).restorePending).toBe(false);
  expect(mockDrive.size).toBe(files + 1);
});
