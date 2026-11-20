import type { SavedBuyer } from "../../buyers/buyer.types";
import { linkInvoice } from "../formRules";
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
  it("uses the fixed ilaçlama line defaults and the last price", () => {
    const p = buildInvoicePrefill(form, buyer(), "1.500,00");
    expect(p.line).toEqual({
      malHizmet: "İlaçlama hizmeti",
      miktar: "1",
      birimFiyat: "1.500,00",
      kdvOrani: "20",
      birim: "C62",
    });
    expect(p.note).toBe("İlaçlama formu no: 2026-0042");
    expect(p.buyer?.aliciUnvan).toBe("ABC LTD");
  });

  it("keeps a person buyer's name fields", () => {
    const p = buildInvoicePrefill(form, buyer({ type: "person", aliciUnvan: "", aliciAdi: "Ayşe", aliciSoyadi: "Kaya" }), "");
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
});
