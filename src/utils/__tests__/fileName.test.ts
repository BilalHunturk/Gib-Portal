import { buildInvoiceFileName } from "../fileName";

const doc = (over: object) =>
  ({ ettn: "aaaa-1", belgeNo: "GIB2026000000001", alici: "Örnek Otel", tarih: "25/12/2026", belgeTuru: "FATURA", ...over }) as any;

it("aynı gün aynı alıcıya kesilen faturaların dosyaları ayrıdır", () => {
  expect(buildInvoiceFileName(doc({}))).toBe("2026-12-25_Fatura_GIB2026000000001_Ornek_Otel");
  expect(buildInvoiceFileName(doc({ belgeNo: "GIB2026000000002" }))).not.toBe(buildInvoiceFileName(doc({})));
  expect(buildInvoiceFileName(doc({ belgeNo: "", ettn: "bbbb-2" }))).toContain("bbbb-2");
});
