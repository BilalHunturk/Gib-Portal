import { extractSmsCode } from "../smsCode";

describe("extractSmsCode", () => {
  it("returns a bare code as is, keeping letter case", () => {
    expect(extractSmsCode("aB3x9K")).toBe("aB3x9K");
    expect(extractSmsCode("  482913 \n")).toBe("482913");
  });

  it("finds the code after a colon in a full SMS text", () => {
    expect(
      extractSmsCode("GIB EARSIV FATURA(INTERAKTIF) ONAYI ICIN SIFRENIZ: Qw7Rt2 B001")
    ).toBe("Qw7Rt2");
  });

  it("falls back to the first word that contains a digit", () => {
    expect(extractSmsCode("Onay kodunuz 5Ka8Zp olup 3 dk gecerlidir")).toBe("5Ka8Zp");
  });

  it("returns null for empty or code-free text", () => {
    expect(extractSmsCode("")).toBeNull();
    expect(extractSmsCode("   ")).toBeNull();
    expect(extractSmsCode("merhaba nasilsin")).toBeNull();
  });
});
