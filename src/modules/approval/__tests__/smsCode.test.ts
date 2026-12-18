import { extractSmsCode, isGibApprovalSms } from "../smsCode";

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

  it("extracts the code from the real GİB SMS (sender GIB, 2026-12) and ignores the B003 suffix", () => {
    expect(
      extractSmsCode("EARSIV FATURA(INTERAKTIF) ONAYI ICIN SMS SIFRENIZ: 4DFMPP B003")
    ).toBe("4DFMPP");
    // Samsung satır sonuyla bölebilir.
    expect(
      extractSmsCode("EARSIV FATURA(INTERAK\nTIF) ONAYI ICIN\nSMS SIFRENIZ:\n4DFMPP B003")
    ).toBe("4DFMPP");
    // Rakamsız kod da (yalnızca harf) iki noktadan sonra doğru alınır.
    expect(
      extractSmsCode("EARSIV FATURA(INTERAKTIF) ONAYI ICIN SMS SIFRENIZ: QWERTY B004")
    ).toBe("QWERTY");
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

describe("isGibApprovalSms", () => {
  it("recognises the real GİB approval SMS, also when wrapped", () => {
    expect(isGibApprovalSms("EARSIV FATURA(INTERAKTIF) ONAYI ICIN SMS SIFRENIZ: 4DFMPP B003")).toBe(true);
    expect(isGibApprovalSms("EARSIV FATURA(INTERAK\nTIF) ONAYI ICIN\nSMS SIFRENIZ:\n4DFMPP B003")).toBe(true);
  });

  it("ignores other one-time-code messages", () => {
    expect(isGibApprovalSms("Banka giris sifreniz: 482913")).toBe(false);
    expect(isGibApprovalSms("Dogrulama kodunuz 5Ka8Zp")).toBe(false);
  });
});
