import type { FirmDocuments } from "../firmDocuments";
import { documentsOf } from "../firmDocuments";

const form = (id: string, buyerVknTckn: string, musteriAdi: string) => ({ id, buyerVknTckn, musteriAdi });
const all = {
  forms: [
    form("vkn", "1234567890", "Başka yazılmış ad"),
    form("ad", "", "abc  gıda ltd. şti."),
    form("baska-vkn", "9999999999", "ABC GIDA LTD. ŞTİ."),
    form("yabanci", "", "XYZ"),
  ],
  plans: [{ id: "p1", musteriAdi: "ABC Gıda Eski" }, { id: "p2", musteriAdi: "" }],
  offers: [{ id: "o1", musteriAdi: "Abc Gıda Ltd. Şti." }],
} as unknown as FirmDocuments;
const ids = (d: FirmDocuments) => [d.forms, d.plans, d.offers].map((l) => l.map((x) => x.id));

it("VKN varsa ona, yoksa ada bakar; aynı adlı başka firma karışmaz", () => {
  const firm = { ad: "ABC GIDA LTD. ŞTİ.", vknTckn: "1234567890" };
  expect(ids(documentsOf(firm, ["ABC GIDA ESKİ"], all))).toEqual([["vkn", "ad"], ["p1"], ["o1"]]);
});

it("kimliksiz alıcıda yalnız ad geçerlidir", () => {
  const forms = [form("ali", "11111111111", "Ali Kaya"), form("veli", "11111111111", "Veli Can")] as any;
  const found = documentsOf({ ad: "ALİ KAYA", vknTckn: "11111111111" }, [], { forms, plans: [], offers: [] });
  expect(found.forms.map((f) => f.id)).toEqual(["ali"]);
});

it("adı boş firma adı boş belgeleri toplamaz", () => {
  expect(ids(documentsOf({ ad: "", vknTckn: "" }, [], all))).toEqual([[], [], []]);
});
