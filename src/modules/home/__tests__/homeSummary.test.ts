import type { TreatmentForm } from "../../treatment/treatment.types";
import { homeSummary, isUninvoiced } from "../homeSummary";

const TODAY = "2026-12-23";
const form = (id: string, over: Partial<TreatmentForm> = {}) =>
  ({ id, status: "signed", tarih: "2026-12-20", updatedAt: "2026-12-20T10:00:00.000Z", ...over }) as TreatmentForm;

it("faturasız sayılan: imzalı, faturasız, son 30 gün", () => {
  expect(isUninvoiced(form("a"), TODAY)).toBe(true);
  expect(isUninvoiced(form("a", { tarih: "2026-11-23" }), TODAY)).toBe(true);
  expect(isUninvoiced(form("a", { tarih: "2026-11-22" }), TODAY)).toBe(false);
  expect(isUninvoiced(form("a", { tarih: "2026-11-20", bitisTarihi: "2026-11-25" }), TODAY)).toBe(true);
  expect(isUninvoiced(form("a", { invoiceEttn: "x" }), TODAY)).toBe(false);
  expect(isUninvoiced(form("a", { status: "draft" }), TODAY)).toBe(false);
  expect(isUninvoiced(form("a", { status: "cancelled" }), TODAY)).toBe(false);
});

it("sayılar ve son ilaçlamalar", () => {
  const list = [
    form("eski", { tarih: "2026-10-01" }),
    form("taslak", { status: "draft", tarih: "2026-12-22" }),
    form("iptal", { status: "cancelled", tarih: "2026-12-23" }),
    form("sabah"),
    form("aksam", { updatedAt: "2026-12-20T18:00:00.000Z" }),
  ];
  const s = homeSummary(list, TODAY);
  expect([s.unsigned, s.uninvoiced]).toEqual([1, 2]);
  expect(s.recent.map((f) => f.id)).toEqual(["taslak", "aksam", "sabah", "eski"]);
  expect(list[0].id).toBe("eski");
  expect(homeSummary(Array.from({ length: 9 }, (_, i) => form(String(i))), TODAY).recent).toHaveLength(5);
});
