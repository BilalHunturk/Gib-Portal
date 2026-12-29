import type { SavedBuyer } from "../../buyers/buyer.types";
import { invoiceCancelling, invoiceDeleted, linkInvoice } from "../formRules";
import { buildInvoicePrefill, buyerForInvoice } from "../invoicePrefill";
import type { TreatmentForm } from "../treatment.types";

const form = {
  id: "f1",
  status: "signed",
  formNo: "2026-0042",
  musteriAdi: "ABC LTD",
  updatedAt: "2026-11-20T11:05:00.000Z",
} as TreatmentForm;

function buyer(extra: Partial<SavedBuyer> = {}): SavedBuyer {
  return {
    id: "b",
    vknTckn: "1234567890",
    type: "corporate",
    displayName: "ABC LTD",
    aliciUnvan: "ABC LTD",
    aliciAdi: "",
    aliciSoyadi: "",
    useCount: 1,
    lastUsedAt: "",
    createdAt: "",
    updatedAt: "",
    ...extra,
  };
}

describe("buildInvoicePrefill", () => {
  const line = (over: object = {}) => ({ malHizmet: "Aylık ilaçlama", miktar: "1", birim: "C62", birimFiyat: "1500", kdvOrani: "20", ...over });
  const withLast = (lines: object[], over: object = {}) => buildInvoicePrefill(form, buyer({ lastInvoice: { lines, ...over } as any }));

  it("uses the fixed ilaçlama line defaults; the price stays empty when unknown", () => {
    const p = buildInvoicePrefill(form, buyer());
    expect(p.line).toEqual({
      malHizmet: "İlaçlama hizmeti",
      miktar: "1",
      birimFiyat: "",
      kdvOrani: "20",
      birim: "C62",
    });
    expect(p.note).toBe("İlaçlama formu no: 2026-0042");
    expect(p.buyer?.aliciUnvan).toBe("ABC LTD");
  });

  it("takes price, quantity and KDV from the firm's own last invoice", () => {
    const p = withLast([line({ miktar: "2", kdvOrani: "10" })]);
    expect(p.line).toMatchObject({ malHizmet: "İlaçlama hizmeti", miktar: "2", birimFiyat: "1500", kdvOrani: "10" });
    expect(p.warning).toBeUndefined();
  });

  it("does not carry tevkifat or other tax silently: keeps the price and warns", () => {
    const p = withLast([line({ vergiCesidi: "9015" })], { faturaTipi: "TEVKIFAT" });
    expect(p.line).toMatchObject({ birimFiyat: "1500", vergiCesidi: "" });
    expect(p.warning).toMatch(/tevkifat, ek vergi/);
  });

  it("picks the ilaçlama line among several; leaves the price empty when unsure", () => {
    const device = line({ malHizmet: "Sinek cihazı", birimFiyat: "9000" });
    expect(withLast([device, line({ malHizmet: "İLAÇLAMA" })]).line.birimFiyat).toBe("1500");
    expect(withLast([device, device]).line.birimFiyat).toBe("");
    expect(withLast([line(), line({ birimFiyat: "700" })]).line.birimFiyat).toBe("");
  });

  it("ignores return and foreign currency invoices", () => {
    expect(withLast([line()], { faturaTipi: "IADE" })).toMatchObject({ line: { birimFiyat: "" } });
    const usd = withLast([line()], { paraBirimi: "USD" });
    expect(usd.line.birimFiyat).toBe("");
    expect(usd.warning).toMatch(/döviz/);
  });

  it("keeps a person buyer's name fields", () => {
    const p = buildInvoicePrefill(form, buyer({ type: "person", aliciUnvan: "", aliciAdi: "Ayşe", aliciSoyadi: "Kaya" }));
    expect(p.buyer).toMatchObject({ type: "person", aliciAdi: "Ayşe", aliciSoyadi: "Kaya" });
    expect(p.line.birimFiyat).toBe("");
  });
});

describe("linkInvoice", () => {
  it("only touches the invoice fields of a signed form", () => {
    const linked = linkInvoice(form, { ettn: "E-1", belgeNo: "GIB2026000000990" }, new Date("2026-11-20T12:00:00.000Z"));
    expect(linked).toEqual({
      ...form,
      invoiceEttn: "E-1",
      invoiceBelgeNo: "GIB2026000000990",
      updatedAt: "2026-11-20T12:00:00.000Z",
    });
  });

  it("refuses a form that already has an invoice", () => {
    const linked = { ...form, invoiceEttn: "E-1", invoiceBelgeNo: "B1" };
    expect(() => linkInvoice(linked, { ettn: "E-2", belgeNo: "B2" }, new Date())).toThrow();
  });

  it("refuses cancelled forms", () => {
    expect(() => linkInvoice({ ...form, status: "cancelled" }, { ettn: "E", belgeNo: "" }, new Date())).toThrow();
  });
});

describe("silinen veya iptali istenen fatura", () => {
  const now = new Date("2026-11-21T09:00:00.000Z");
  const linked = { ...form, invoiceEttn: "E-1", invoiceBelgeNo: "B1" };

  it("silinen taslağın formu yeniden faturalanabilir", () => {
    const free = invoiceDeleted(linked, now)!;
    expect(free).toEqual({ ...form, updatedAt: now.toISOString() });
    expect(linkInvoice(free, { ettn: "E-2", belgeNo: "B2" }, now)).toMatchObject({ invoiceEttn: "E-2" });
    expect(invoiceDeleted(form, now)).toBeNull();
  });

  it("iptal talebinde bağ kalır ama yeni fatura bağlanabilir", () => {
    const waiting = invoiceCancelling(linked, now)!;
    expect(waiting).toMatchObject({ invoiceEttn: "E-1", invoiceCancelling: true });
    expect(invoiceCancelling(waiting, now)).toBeNull();
    const next = linkInvoice(waiting, { ettn: "E-2", belgeNo: "B2" }, now);
    expect(next).toMatchObject({ invoiceEttn: "E-2", invoiceBelgeNo: "B2" });
    expect(next.invoiceCancelling).toBeUndefined();
  });
});

describe("buyerForInvoice", () => {
  it("uses the customer stored on the form, not the shared buyers row", () => {
    const f = {
      ...form,
      buyerVknTckn: "11111111111",
      customer: { vknTckn: "11111111111", unvan: "", adi: "Ali", soyadi: "Veli", vergiDairesi: "", adres: "A Sk.", mahalleSemtIlce: "Atakum", sehir: "Samsun" },
    } as TreatmentForm;
    const b = buyerForInvoice(f, buyer({ vknTckn: "11111111111", type: "person", aliciUnvan: "", aliciAdi: "Başka", aliciSoyadi: "Kişi" }));
    expect(b).toMatchObject({ type: "person", vknTckn: "11111111111", aliciAdi: "Ali", aliciSoyadi: "Veli", adres: "A Sk.", sehir: "Samsun" });
  });

  it("falls back to the saved buyer when the form has no customer details", () => {
    expect(buyerForInvoice(form, buyer())).toMatchObject({ aliciUnvan: "ABC LTD" });
    expect(buyerForInvoice(form, undefined)).toBeNull();
  });

  it("carries name and address of a customer without a tax number", () => {
    const f = {
      ...form,
      customer: { vknTckn: "", unvan: "Bakkal", adi: "", soyadi: "", vergiDairesi: "", adres: "Cad 1", mahalleSemtIlce: "", sehir: "" },
    } as TreatmentForm;
    expect(buyerForInvoice(f, null)).toMatchObject({ vknTckn: "", aliciUnvan: "Bakkal", adres: "Cad 1" });
    expect(buyerForInvoice(f, buyer())).toMatchObject({ vknTckn: "1234567890" });
  });
});
