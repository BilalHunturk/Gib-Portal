import type { GibDocument } from "../../../../models/gibDocument";
import { parseDocumentDate } from "../invoiceListDate";
import { applyUpdates, sortByDateDesc } from "../invoiceListMerge";

const doc = (ettn: string, tarih: string, onayDurumu = "Onaylanmadı") => ({ ettn, belgeNo: ettn, tarih, onayDurumu }) as GibDocument;
const range = { start: new Date(2026, 11, 1), end: new Date(2026, 11, 22) };

it("tarih biçimlerini aynı güne çevirir, geçersizi kabul etmez", () => {
  const day = new Date(2026, 2, 5).getTime();
  for (const text of ["05/03/2026", "05.03.2026", "05-03-2026", "2026-03-05", "2026/03/05"]) {
    expect(parseDocumentDate(text)).toBe(day);
  }
  expect(parseDocumentDate("")).toBe(0);
  expect(parseDocumentDate("saçma")).toBe(0);
});

it("yeniden eskiye sıralar, verilen listeyi değiştirmez", () => {
  const docs = [doc("a", "01/12/2026"), doc("b", "20/12/2026"), doc("c", "05/12/2026")];
  expect(sortByDateDesc(docs).map((d) => d.ettn)).toEqual(["b", "c", "a"]);
  expect(docs[0].ettn).toBe("a");
});

it("aynı günde yeni numaralı fatura üstte durur", () => {
  const docs = [doc("GIB2026000000008", "20/12/2026"), doc("GIB2026000000012", "20/12/2026"), doc("GIB2026000000009", "20/12/2026")];
  expect(sortByDateDesc(docs).map((d) => d.belgeNo.slice(-2))).toEqual(["12", "09", "08"]);
});

it("yeni oluşan faturayı ekler, değişeni günceller", () => {
  const current = [doc("a", "05/12/2026")];
  expect(applyUpdates(current, [doc("yeni", "22/12/2026")], range).map((d) => d.ettn)).toEqual(["yeni", "a"]);
  expect(applyUpdates(current, [doc("a", "05/12/2026", "Onaylandı")], range)).toMatchObject([{ onayDurumu: "Onaylandı" }]);
});

it("gösterilen aralığın dışındaki yeni fatura listeye girmez", () => {
  const current = [doc("a", "05/12/2026")];
  expect(applyUpdates(current, [doc("yeni", "30/11/2026")], range)).toBe(current);
});
