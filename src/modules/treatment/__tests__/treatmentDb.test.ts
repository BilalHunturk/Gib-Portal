import type { TreatmentForm } from "../treatment.types";

/**
 * Minimal in-memory stand-in for expo-sqlite: understands the few statement
 * shapes the repository uses (INSERT OR REPLACE / SELECT ... WHERE id|key = ? /
 * SELECT ... ORDER BY updatedAt DESC / SELECT formNo).
 */
function createFakeDb() {
  const tables = new Map<string, Map<string, Record<string, any>>>();
  const table = (name: string) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name)!;
  };

  const parseInsert = (sql: string) => {
    const m = sql.match(/INSERT OR REPLACE INTO (\w+)\s*\(([^)]+)\)/i);
    if (!m) throw new Error(`unsupported: ${sql}`);
    return { name: m[1], cols: m[2].split(",").map((c) => c.trim()) };
  };

  return {
    execAsync: jest.fn(async () => undefined),
    runAsync: jest.fn(async (sql: string, ...params: any[]) => {
      if (/^\s*DELETE FROM (\w+) WHERE id = \?/i.test(sql)) {
        const name = sql.match(/DELETE FROM (\w+)/i)![1];
        table(name).delete(params[0]);
        return;
      }
      if (/^\s*CREATE/i.test(sql)) return;
      const { name, cols } = parseInsert(sql);
      const row: Record<string, any> = {};
      cols.forEach((c, i) => (row[c] = params[i]));
      table(name).set(String(row.id ?? row.key), row);
    }),
    getFirstAsync: jest.fn(async (sql: string, ...params: any[]) => {
      const name = sql.match(/FROM (\w+)/i)![1];
      return table(name).get(String(params[0])) ?? null;
    }),
    getAllAsync: jest.fn(async (sql: string) => {
      const name = sql.match(/FROM (\w+)/i)![1];
      const rows = [...table(name).values()];
      if (/ORDER BY updatedAt DESC/i.test(sql)) {
        rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      }
      return rows;
    }),
  };
}

const mockDb = createFakeDb();

jest.mock("../../../storage/database", () => ({
  initDatabase: jest.fn(async () => undefined),
  getDatabase: () => mockDb,
}));

import {
  allFormNumbers,
  deleteForm,
  getForm,
  getSetting,
  listForms,
  saveForm,
  setSetting,
} from "../treatmentDb";

function form(id: string, updatedAt: string, extra: Partial<TreatmentForm> = {}): TreatmentForm {
  return {
    id,
    status: "draft",
    createdAt: updatedAt,
    updatedAt,
    buyerVknTckn: "1234567890",
    musteriAdi: "ŞAHİN GIDA",
    uygulamaAdresi: "Deneme Mh. İlkadım / Samsun",
    uygulayicilar: "Veli Örnek",
    biocides: [],
    uygulamaSekilleri: ["ulv"],
    hedefZararli: "Hamamböceği",
    tarih: "2026-11-20",
    baslangicSaati: "10:00",
    bitisSaati: "11:00",
    yerTuru: "isyeri",
    alanM2: "120",
    oneriler: "2 saat havalandırın",
    ...extra,
  };
}

describe("treatmentDb", () => {
  it("round-trips a whole form", async () => {
    const f = form("a", "2026-11-20T10:00:00.000Z", { status: "signed", formNo: "2026-0001" });
    await saveForm(f);
    await expect(getForm("a")).resolves.toEqual(f);
  });

  it("lists forms newest first", async () => {
    await saveForm(form("old", "2026-11-01T10:00:00.000Z"));
    await saveForm(form("new", "2026-11-25T10:00:00.000Z"));
    const ids = (await listForms()).map((f) => f.id);
    expect(ids.indexOf("new")).toBeLessThan(ids.indexOf("old"));
  });

  it("keeps images out of the list but returns them from getForm", async () => {
    const heavy = form("img", "2026-11-03T10:00:00.000Z", {
      status: "signed",
      formNo: "2026-0009",
      musteriImzaPng: "data:image/png;base64,CUST",
      firmSnapshot: {
        firmaAdi: "F", adres: "", mesulMudur: "", uygulayicilar: "", telefon: "",
        izinTarihi: "", izinSayisi: "", ekipSorumlusu: "",
        logoPng: "data:image/png;base64,LOGO",
        stampPng: "data:image/png;base64,STAMP",
        ekipSorumlusuImzaPng: "data:image/png;base64,LEAD",
      },
    });
    await saveForm(heavy);

    const listed = (await listForms()).find((f) => f.id === "img")!;
    expect(JSON.stringify(listed)).not.toContain("base64");
    expect(listed.formNo).toBe("2026-0009");

    await expect(getForm("img")).resolves.toEqual(heavy);
  });

  it("reads form numbers without parsing the form JSON", async () => {
    mockDb.runAsync(
      "INSERT OR REPLACE INTO treatment_forms (id, json, status, formNo, buyerVknTckn, updatedAt) VALUES (?, ?, ?, ?, ?, ?)",
      "broken", "{not json", "signed", "2026-0077", "1", "2026-11-04T00:00:00.000Z"
    );
    expect(await allFormNumbers()).toContain("2026-0077");
  });

  it("returns every assigned form number", async () => {
    await saveForm(form("n1", "2026-11-02T10:00:00.000Z", { formNo: "2026-0005" }));
    expect(await allFormNumbers()).toContain("2026-0005");
  });

  it("deletes a form and its images but keeps its number taken", async () => {
    await saveForm(form("del", "2026-11-06T10:00:00.000Z", { status: "signed", formNo: "2026-0099", musteriImzaPng: "x" }));
    await deleteForm("del");
    await expect(getForm("del")).resolves.toBeNull();
    expect((await listForms()).map((f) => f.id)).not.toContain("del");
    expect(await allFormNumbers()).toContain("2026-0099");
  });

  it("returns the fallback for a missing setting and stores values", async () => {
    await expect(getSetting("yok", ["a"])).resolves.toEqual(["a"]);
    await setSetting("sonIlaclamaFiyati", "1.500,00");
    await expect(getSetting("sonIlaclamaFiyati", "")).resolves.toBe("1.500,00");
  });
});
