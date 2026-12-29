import { repeatableTemplate } from "../repeatTemplate";

const line = { malHizmet: "İlaçlama", miktar: "1", birim: "C62", birimFiyat: "1000", kdvOrani: "20", vergiCesidi: "" };

it("düz satış faturası olduğu gibi taşınır, uyarı çıkmaz", () => {
  const { template, warning } = repeatableTemplate({ lines: [line], note: "n", faturaTipi: "SATIS", paraBirimi: "TRY" });
  expect(template).toMatchObject({ lines: [line], note: "n", faturaTipi: "SATIS", paraBirimi: "TRY" });
  expect(warning).toBe("");
  expect(repeatableTemplate({ lines: [{ ...line, vergiCesidi: " " }] }).warning).toBe("");
});

it("iade tipi korunur", () => {
  expect(repeatableTemplate({ lines: [line], faturaTipi: "IADE" })).toMatchObject({ template: { faturaTipi: "IADE" }, warning: "" });
});

it("tevkifat taşınmaz ve söylenir", () => {
  const { template, warning } = repeatableTemplate({ lines: [line], faturaTipi: "TEVKIFAT" });
  expect(template).toMatchObject({ faturaTipi: "SATIS", lines: [{ birimFiyat: "1000" }] });
  expect(warning).toMatch(/tevkifat/);
});

it("dövizli fiyat TL gibi taşınmaz", () => {
  const { template, warning } = repeatableTemplate({ lines: [line], paraBirimi: "USD", dovzTLkur: "42,5" });
  expect(template).toMatchObject({ paraBirimi: "TRY", dovzTLkur: "0", lines: [{ birimFiyat: "" }] });
  expect(warning).toMatch(/döviz/);
});

it("ek vergi taşınmaz ve söylenir", () => {
  const { template, warning } = repeatableTemplate({ lines: [{ ...line, vergiCesidi: "9015" }] });
  expect(template.lines[0].vergiCesidi).toBe("");
  expect(warning).toMatch(/ek vergi/);
});
