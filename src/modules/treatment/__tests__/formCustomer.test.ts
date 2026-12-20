import { emptyCustomer } from "../customer";
import { customerFields, renameCustomer } from "../formRules";

const abc = { ...emptyCustomer(), vknTckn: "1234567890", unvan: "ABC Gıda", adres: "Lise 1", mahalleSemtIlce: "Atakum", sehir: "Samsun" };

it("firmadan açılan formda ad, adres ve fatura alıcısı dolu gelir", () => {
  expect(customerFields(abc)).toEqual({
    buyerVknTckn: "1234567890", musteriAdi: "ABC Gıda", uygulamaAdresi: "Lise 1, Atakum, Samsun", customer: abc,
  });
});

it("ad başka müşteriye çevrilince eski firmanın numarası formda kalmaz", () => {
  expect(renameCustomer({ customer: abc, buyerVknTckn: "1234567890" }, "Başka Ltd")).toEqual({
    musteriAdi: "Başka Ltd", customer: undefined, buyerVknTckn: "",
  });
});

it("ad aynı kalınca ya da firma bağlı değilken yalnız ad değişir", () => {
  expect(renameCustomer({ customer: abc, buyerVknTckn: "1234567890" }, "ABC Gıda ")).toEqual({ musteriAdi: "ABC Gıda " });
  expect(renameCustomer({ buyerVknTckn: "" }, "Yeni")).toEqual({ musteriAdi: "Yeni" });
});
