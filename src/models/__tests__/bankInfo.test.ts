import {
  bankInfoLines,
  formatIban,
  hasBankInfo,
  isBankInfoLine,
  validateIban,
} from "../bankInfo";

// Yaygın kullanılan örnek (geçerli kontrol haneli) Türkiye IBAN'ı.
const VALID = "TR330006100519786457841326";

describe("bankInfo", () => {
  it("accepts a valid IBAN written with spaces and lower case", () => {
    expect(validateIban("tr33 0006 1005 1978 6457 8413 26")).toBeNull();
    expect(validateIban("")).toBeNull();
  });

  it("rejects a mistyped IBAN", () => {
    expect(validateIban("TR330006100519786457841327")).toMatch(/kontrol hanesi/);
    expect(validateIban("TR33000610051978645784132")).toMatch(/26 karakter/);
    expect(validateIban("TR33-0006")).toMatch(/harf ve rakam/);
  });

  it("groups the IBAN in fours", () => {
    expect(formatIban(VALID)).toBe("TR33 0006 1005 1978 6457 8413 26");
  });

  it("builds note lines in order IBAN, holder, bank and skips empty fields", () => {
    expect(
      bankInfoLines({ iban: VALID, hesapSahibi: "  Murat   YAPICI ", banka: "Ziraat Bankası" })
    ).toEqual([
      "IBAN: TR33 0006 1005 1978 6457 8413 26",
      "Hesap Sahibi: Murat YAPICI",
      "Banka: Ziraat Bankası",
    ]);
    expect(bankInfoLines({ iban: "", hesapSahibi: "", banka: "Ziraat" })).toEqual(["Banka: Ziraat"]);
    expect(hasBankInfo({ iban: " ", hesapSahibi: "", banka: "" })).toBe(false);
  });

  it("recognises its own lines but not ordinary note text", () => {
    expect(isBankInfoLine("IBAN: TR33 0006")).toBe(true);
    expect(isBankInfoLine("  Hesap Sahibi: X")).toBe(true);
    expect(isBankInfoLine("Banka: Ziraat")).toBe(true);
    expect(isBankInfoLine("Banka havalesi ile ödenecektir")).toBe(false);
    expect(isBankInfoLine("Kasım ayı ilaçlaması")).toBe(false);
  });
});
