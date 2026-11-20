import type { SavedBuyer } from "../../buyers/buyer.types";
import { linkInvoice } from "../formRules";
import { buildInvoicePrefill } from "../invoicePrefill";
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
    expect(p.buyer.aliciUnvan).toBe("ABC LTD");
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

  it("refuses cancelled forms", () => {
    expect(() => linkInvoice({ ...form, status: "cancelled" }, { ettn: "E", belgeNo: "" }, new Date())).toThrow();
  });
});
