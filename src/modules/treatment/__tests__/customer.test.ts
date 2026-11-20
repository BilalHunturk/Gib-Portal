import type { SavedBuyer } from "../../buyers/buyer.types";
import {
  customerAddress,
  customerDisplayName,
  customerFromBuyer,
  customerToInvoiceInput,
  emptyCustomer,
} from "../customer";

function buyer(extra: Partial<SavedBuyer>): SavedBuyer {
  return {
    id: "1",
    vknTckn: "1234567890",
    type: "corporate",
    displayName: "ABC GIDA LTD",
    aliciUnvan: "ABC GIDA LTD",
    aliciAdi: "",
    aliciSoyadi: "",
    vergiDairesi: "19 Mayıs",
    adres: "Cumhuriyet Mh. 12. Sk. No: 4",
    mahalleSemtIlce: "Atakum",
    sehir: "Samsun",
    useCount: 1,
    lastUsedAt: "",
    createdAt: "",
    updatedAt: "",
    ...extra,
  };
}

describe("customer helpers", () => {
  it("takes a corporate buyer's unvan and joins the address", () => {
    const c = customerFromBuyer(buyer({}));
    expect(customerDisplayName(c)).toBe("ABC GIDA LTD");
    expect(customerAddress(c)).toBe("Cumhuriyet Mh. 12. Sk. No: 4, Atakum, Samsun");
  });

  it("uses ad soyad for a person and skips empty address parts", () => {
    const c = customerFromBuyer(
      buyer({ vknTckn: "12345678901", type: "person", aliciUnvan: "", aliciAdi: "Ayşe", aliciSoyadi: "Kaya", mahalleSemtIlce: "" })
    );
    expect(customerDisplayName(c)).toBe("Ayşe Kaya");
    expect(customerAddress(c)).toBe("Cumhuriyet Mh. 12. Sk. No: 4, Samsun");
  });

  it("maps back to an invoice input so the buyer can be saved for invoicing", () => {
    const input = customerToInvoiceInput({ ...emptyCustomer(), vknTckn: "1234567890", unvan: "X A.Ş.", sehir: "Samsun" });
    expect(input).toMatchObject({ vknTckn: "1234567890", aliciUnvan: "X A.Ş.", sehir: "Samsun", ulke: "Türkiye", lines: [] });

    const person = customerToInvoiceInput({ ...emptyCustomer(), vknTckn: "12345678901", adi: "Ali", soyadi: "Veli" });
    expect(person).toMatchObject({ aliciUnvan: "", aliciAdi: "Ali", aliciSoyadi: "Veli" });
  });
});
