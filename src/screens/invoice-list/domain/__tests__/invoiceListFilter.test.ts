import { GibDocument } from "../../../../models/gibDocument";
import {
  countByStatus,
  filterDocuments,
  formatDateRange,
} from "../invoiceListFilter";

function doc(partial: Partial<GibDocument>): GibDocument {
  return {
    ettn: "e",
    belgeNo: "",
    alici: "",
    aliciVknTckn: "",
    tarih: "",
    tutar: "",
    onayDurumu: "Onaylanmadı",
    belgeTuru: "FATURA",
    raw: null,
    ...partial,
  };
}

const docs = [
  doc({ ettn: "1", alici: "İSTANBUL GIDA LTD", belgeNo: "GIB2026000000001", onayDurumu: "Onaylandı" }),
  doc({ ettn: "2", alici: "Ayşe Yılmaz", belgeNo: "GIB2026000000002", aliciVknTckn: "12345678901" }),
  doc({ ettn: "3", alici: "Test Alici", belgeNo: "GIB2026000000003" }),
];

describe("filterDocuments", () => {
  it("durumla süzer", () => {
    expect(filterDocuments(docs, { query: "", status: "approved" }).map((d) => d.ettn)).toEqual(["1"]);
    expect(filterDocuments(docs, { query: "", status: "draft" }).map((d) => d.ettn)).toEqual(["2", "3"]);
    expect(filterDocuments(docs, { query: "", status: "all" })).toHaveLength(3);
  });

  it("Türkçe büyük/küçük harf duyarsız arar", () => {
    expect(filterDocuments(docs, { query: "istanbul", status: "all" }).map((d) => d.ettn)).toEqual(["1"]);
    expect(filterDocuments(docs, { query: "AYŞE", status: "all" }).map((d) => d.ettn)).toEqual(["2"]);
  });

  it("belge no ve VKN/TCKN ile arar", () => {
    expect(filterDocuments(docs, { query: "0003", status: "all" }).map((d) => d.ettn)).toEqual(["3"]);
    expect(filterDocuments(docs, { query: "123456", status: "all" }).map((d) => d.ettn)).toEqual(["2"]);
  });
});

describe("countByStatus", () => {
  it("aramaya göre sayar", () => {
    expect(countByStatus(docs, "")).toEqual({ all: 3, approved: 1, draft: 2 });
    expect(countByStatus(docs, "test")).toEqual({ all: 1, approved: 0, draft: 1 });
  });
});

describe("formatDateRange", () => {
  const d = (s: string) => new Date(`${s}T12:00:00`);

  it.each([
    ["2026-11-01", "2026-11-09", "1–9 Kasım 2026"],
    ["2026-11-09", "2026-11-09", "9 Kasım 2026"],
    ["2026-10-28", "2026-11-03", "28 Ekim – 3 Kasım 2026"],
    ["2025-12-30", "2026-01-02", "30 Aralık 2025 – 2 Ocak 2026"],
  ])("%s..%s -> %s", (start, end, expected) => {
    expect(formatDateRange(d(start), d(end))).toBe(expected);
  });
});
