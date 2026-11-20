import { matchesFormQuery, sortForms } from "../formSearch";
import type { TreatmentForm } from "../treatment.types";

function form(extra: Partial<TreatmentForm>): TreatmentForm {
  return {
    id: "x",
    status: "signed",
    formNo: "2026-0042",
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    signedAt: "2026-11-20T11:00:00.000Z",
    buyerVknTckn: "1234567890",
    musteriAdi: "ŞAHİN GIDA LTD",
    uygulamaAdresi: "Atakum / Samsun",
    uygulayicilar: "",
    biocides: [],
    uygulamaSekilleri: [],
    hedefZararli: "",
    tarih: "2026-11-20",
    baslangicSaati: "",
    bitisSaati: "",
    yerTuru: "isyeri",
    alanM2: "",
    oneriler: "",
    ...extra,
  };
}

describe("matchesFormQuery", () => {
  const f = form({});

  it("matches customer names with Turkish case", () => {
    expect(matchesFormQuery(f, "şahin")).toBe(true);
    expect(matchesFormQuery(f, "ŞAHİN gıda")).toBe(true);
  });

  it("matches VKN, form number, address and date", () => {
    expect(matchesFormQuery(f, "1234567890")).toBe(true);
    expect(matchesFormQuery(f, "0042")).toBe(true);
    expect(matchesFormQuery(f, "atakum")).toBe(true);
    expect(matchesFormQuery(f, "20.11.2026")).toBe(true);
  });

  it("matches everything for an empty query and nothing for an unrelated one", () => {
    expect(matchesFormQuery(f, "  ")).toBe(true);
    expect(matchesFormQuery(f, "ilbar")).toBe(false);
  });
});

describe("sortForms", () => {
  it("puts drafts first, then newest signed/cancelled first", () => {
    const sorted = sortForms([
      form({ id: "old", signedAt: "2026-11-01T10:00:00.000Z" }),
      form({ id: "draft", status: "draft", formNo: undefined, signedAt: undefined, updatedAt: "2026-10-01T00:00:00.000Z" }),
      form({ id: "new", signedAt: "2026-11-25T10:00:00.000Z" }),
    ]);
    expect(sorted.map((f) => f.id)).toEqual(["draft", "new", "old"]);
  });
});
