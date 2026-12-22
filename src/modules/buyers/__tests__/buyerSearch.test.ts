import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import { initFirmTables, saveDetail, saveWeek, updateFirm } from "../../firms/firmDb";
import type { FirmInvoice } from "../../firms/firm.types";
import { listBuyerNames, searchBuyers } from "../buyerRepository";

const COLUMNS = `id, vknTckn, type, displayName, aliciUnvan, aliciAdi, aliciSoyadi, vergiDairesi, adres, mahalleSemtIlce, sehir, ulke, tel, eposta, websitesi, useCount, lastUsedAt, createdAt, updatedAt, lastInvoiceJson`;
const addBuyer = (n: number, ad: string, vkn = String(2000000000 + n)) =>
  mockDb.runAsync(
    `INSERT INTO buyers (${COLUMNS}) VALUES (${COLUMNS.split(",").map(() => "?").join(",")})`,
    `b${n}`, vkn, "corporate", ad, ad, "", "", "", "", "", "", "", "", "", "", 1, new Date(2026, 0, 1, 0, n).toISOString(), "", "", null
  );
const inv = (ettn: string, vkn: string, ad: string, firmId = `vkn:${vkn}`): FirmInvoice => ({
  ettn, belgeNo: ettn, firmId, ad, vknTckn: vkn, tarih: "2026-10-06", tutar: "1", sayilir: true,
});

beforeEach(async () => {
  mockDb = openTestDb();
  await mockDb.execAsync(`CREATE TABLE buyers (${COLUMNS.replace(/,/g, " TEXT,")} TEXT)`);
  await initFirmTables();
});

it("en son kullanılan 300 kaydın dışındaki alıcıyı da bulur", async () => {
  await addBuyer(0, "Eski Lokanta");
  for (let i = 1; i <= 320; i++) await addBuyer(i, `Firma ${i}`);
  expect((await searchBuyers("eski lok")).map((b) => b.displayName)).toEqual(["Eski Lokanta"]);
});

it("yalnız faturalardan gelen firmayı adresi ve son faturasıyla önerir", async () => {
  await saveWeek({ start: "2026-10-05", end: "2026-10-11" }, [inv("a", "1234567890", "ABC Gıda")], true);
  await saveDetail("vkn:1234567890", "a", {
    type: "corporate", vergiDairesi: "Gaziler", adres: "Lise Cad. 1", mahalleSemtIlce: "Atakum", sehir: "Samsun",
    lastInvoiceJson: '{"lines":[{"malHizmet":"İlaçlama"}]}',
  } as any);
  const [found] = await searchBuyers("abc");
  expect(found).toMatchObject({
    vknTckn: "1234567890", type: "corporate", displayName: "ABC Gıda", aliciUnvan: "ABC Gıda", vergiDairesi: "Gaziler",
    adres: "Lise Cad. 1", mahalleSemtIlce: "Atakum", sehir: "Samsun",
  });
  expect(found.lastInvoice?.lines[0].malHizmet).toBe("İlaçlama");
  expect(await searchBuyers("1234567890")).toHaveLength(1);
});

it("aynı firma iki yerde varsa kayıtlı alıcı gelir", async () => {
  await addBuyer(1, "ABC (kayıtlı)", "1234567890");
  await saveWeek({ start: "2026-10-05", end: "2026-10-11" }, [inv("a", "1234567890", "ABC Gıda"), inv("b", "1111111112", "ABC Yapı")], true);
  expect((await searchBuyers("abc")).map((b) => b.displayName)).toEqual(["ABC (kayıtlı)", "ABC Yapı"]);
});

it("şahısta ad ve soyad ayrılır; elle düzeltilen ad faturaya da gider", async () => {
  await saveWeek({ start: "2026-10-05", end: "2026-10-11" }, [inv("a", "12345678901", "ALİ CAN KAYA")], true);
  expect((await searchBuyers("kaya"))[0]).toMatchObject({ type: "person", aliciUnvan: "", aliciAdi: "ALİ CAN", aliciSoyadi: "KAYA" });
  await saveDetail("vkn:12345678901", "a", { type: "person", aliciAdi: "ALİ CAN", aliciSoyadi: "KAYA" } as any);
  await updateFirm("vkn:12345678901", { ad: "Ali Kayalı" });
  expect((await searchBuyers("kaya"))[0]).toMatchObject({ aliciAdi: "Ali", aliciSoyadi: "Kayalı" });
});

it("boş arama sonuç vermez", async () => {
  await addBuyer(1, "A");
  expect(await searchBuyers("  ")).toEqual([]);
});

it("ad önerilerinde kayıtlı alıcılar ve firmalar birlikte gelir", async () => {
  await addBuyer(1, "Eski");
  await addBuyer(2, "Yeni");
  await saveWeek({ start: "2026-10-05", end: "2026-10-11" }, [inv("a", "1234567890", "ABC Gıda")], true);
  expect(await listBuyerNames()).toEqual(["Yeni", "Eski", "ABC Gıda"]);
});
