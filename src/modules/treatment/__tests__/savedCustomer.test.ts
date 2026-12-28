import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import { addManualFirm, initFirmTables, saveAddress, saveDetail, saveWeek } from "../../firms/firmDb";
import { loadCustomers, matchCustomers } from "../customerSearch";
import { savedBuyerForForm } from "../formBuyer";
import { buildInvoicePrefill, buyerForInvoice } from "../invoicePrefill";

const COLUMNS = `id, vknTckn, type, displayName, aliciUnvan, aliciAdi, aliciSoyadi, vergiDairesi, adres, mahalleSemtIlce, sehir, ulke, tel, eposta, websitesi, useCount, lastUsedAt, createdAt, updatedAt, lastInvoiceJson`;
const priced = (birimFiyat: string) => JSON.stringify({ lines: [{ malHizmet: "İlaçlama", miktar: "1", birim: "C62", birimFiyat, kdvOrani: "20" }] });

const addBuyer = (vkn: string, ad: string, lastUsedAt: string, price: string) =>
  mockDb.runAsync(
    `INSERT INTO buyers (${COLUMNS}) VALUES (${COLUMNS.split(",").map(() => "?").join(",")})`,
    `b${vkn}`, vkn, "corporate", ad, ad, "", "", "", "Buyer Sk.", "", "", "", "0362", "", "", 1, lastUsedAt, "", "", priced(price)
  );

async function addFirm(vkn: string, ad: string, tarih: string, price: string, firmId = `vkn:${vkn}`) {
  await saveWeek({ start: tarih, end: tarih }, [{ ettn: firmId, belgeNo: firmId, firmId, ad, vknTckn: vkn, tarih, tutar: "1", sayilir: true }], true);
  await saveDetail(firmId, firmId, { type: "corporate", adres: `${ad} Cad.`, mahalleSemtIlce: "Atakum", sehir: "Samsun", tel: "05551112233", lastInvoiceJson: priced(price) } as any);
}

const form = (over: object) => ({ id: "f", status: "signed", formNo: "2026-1", buyerVknTckn: "", musteriAdi: "", ...over }) as any;
async function prefill(over: object) {
  const f = form(over);
  return buildInvoicePrefill(f, buyerForInvoice(f, await savedBuyerForForm(f)));
}
const price = async (over: object) => (await prefill(over)).line.birimFiyat;

beforeEach(async () => {
  mockDb = openTestDb();
  await mockDb.execAsync(`CREATE TABLE buyers (${COLUMNS.replace(/,/g, " TEXT,")} TEXT)`);
  await initFirmTables();
});

describe("formdan faturada fiyat", () => {
  it("her firmanın kendi son fiyatı gelir; tanınmayan müşteride boş kalır", async () => {
    await addFirm("1111111111", "A Otel", "2026-12-01", "1000");
    await addFirm("2222222222", "B Market", "2026-12-02", "2500");
    expect(await price({ buyerVknTckn: "1111111111", musteriAdi: "A Otel" })).toBe("1000");
    expect(await price({ buyerVknTckn: "2222222222", musteriAdi: "B Market" })).toBe("2500");
    expect(await price({ musteriAdi: "Yeni Müşteri" })).toBe("");
  });

  it("uygulamadan kesilen ile GİB'den gelen faturanın yenisi geçerlidir", async () => {
    await addFirm("1111111111", "A Otel", "2026-12-10", "1200");
    await addBuyer("1111111111", "A Otel", "2026-11-01T10:00:00.000Z", "1000");
    expect(await price({ buyerVknTckn: "1111111111", musteriAdi: "A Otel" })).toBe("1200");
    await mockDb.runAsync(`UPDATE buyers SET lastUsedAt = '2026-12-20T10:00:00.000Z'`);
    expect(await price({ buyerVknTckn: "1111111111", musteriAdi: "A Otel" })).toBe("1000");
  });

  it("adı elle yazılmış formda firma addan bulunur, vergi numarası da gelir", async () => {
    await addFirm("1111111111", "A OTEL", "2026-12-01", "1000");
    const p = await prefill({ musteriAdi: "a otel" });
    expect(p.buyer).toMatchObject({ vknTckn: "1111111111", adres: "A OTEL Cad." });
    expect(p.line.birimFiyat).toBe("1000");
  });

  it("kimliksiz alıcıların ortak numarasından başkasının fiyatı gelmez", async () => {
    await addBuyer("11111111111", "Başka Kişi", "2026-12-20T10:00:00.000Z", "9999");
    const customer = { vknTckn: "11111111111", unvan: "", adi: "Ali", soyadi: "Veli", vergiDairesi: "", adres: "", mahalleSemtIlce: "", sehir: "" };
    const p = await prefill({ buyerVknTckn: "11111111111", musteriAdi: "Ali Veli", customer });
    expect(p.line.birimFiyat).toBe("");
    expect(p.buyer).toMatchObject({ aliciAdi: "Ali", aliciSoyadi: "Veli" });
  });
});

describe("formda müşteri arama", () => {
  const find = async (query: string, limit = 6) => matchCustomers(await loadCustomers(), query, limit);

  it("ad, vergi no, telefon ve ilçeyle bulur; seçilen müşteri numarası ve adresiyle gelir", async () => {
    await addFirm("1111111112", "İnci Otel", "2026-12-01", "1000");
    for (const query of ["inci", "1111111112", "0555 111", "otel atakum"]) {
      expect((await find(query)).map((o) => o.ad)).toEqual(["İnci Otel"]);
    }
    const [o] = await find("inci");
    expect(o).toMatchObject({ adres: "İnci Otel Cad., Atakum, Samsun", customer: { vknTckn: "1111111112", unvan: "İnci Otel" } });
    expect(await find("i")).toEqual([]);
    expect(await find("yok böyle")).toEqual([]);
  });

  it("birden çok adresi olan firma her adresiyle çıkar", async () => {
    await addManualFirm({ ad: "Zincir Market", adres: "Merkez Şube" }, "1");
    await saveAddress({ id: "ek", firmId: "el:1", adres: "Depo", ilce: "", sehir: "", kaynak: "elle", ana: false });
    expect((await find("zincir")).map((o) => o.adres)).toEqual(["Merkez Şube", "Depo"]);
    expect((await find("zincir depo")).map((o) => o.customer.adres)).toEqual(["Depo"]);
    expect(await find("zincir", 1)).toHaveLength(1);
  });

  it("Firmalar'da olmayan kayıtlı alıcı da çıkar, olan iki kez çıkmaz", async () => {
    await addFirm("1111111112", "İnci Otel", "2026-12-01", "1000");
    await addBuyer("1111111112", "İnci Otel", "2026-12-20", "1");
    await addBuyer("3333333333", "İnci Pastane", "2026-12-20", "1");
    expect((await find("inci")).map((o) => o.ad)).toEqual(["İnci Otel", "İnci Pastane"]);
  });
});
