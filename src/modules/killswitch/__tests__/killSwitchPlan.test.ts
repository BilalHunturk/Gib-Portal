import { KOD_SHA256, decide, parseFlag } from "../killSwitchPlan";

describe("parseFlag", () => {
  it("geçerli bayrağı okur", () => {
    expect(parseFlag('{"v": "1"}')).toEqual({ v: "1" });
    expect(parseFlag('{"v": "abc", "x": 1}')).toEqual({ v: "abc" });
  });

  it("bozuk ya da eksik içeriği yok sayar", () => {
    expect(parseFlag("")).toBeNull();
    expect(parseFlag("<html>404</html>")).toBeNull();
    expect(parseFlag('{"v": 1}')).toBeNull();
    expect(parseFlag('{"imha": true}')).toBeNull();
    expect(parseFlag("null")).toBeNull();
    expect(parseFlag("[]")).toBeNull();
  });
});

describe("decide", () => {
  const flag = { v: "x" };
  const wrong = "0".repeat(64);

  it("doğru parolayla silmeyi başlatır", () => {
    expect(decide(flag, KOD_SHA256, "none")).toBe("wipe");
  });

  it("özet büyük harfle gelse de eşleşir", () => {
    expect(decide(flag, KOD_SHA256.toUpperCase(), "none")).toBe("wipe");
  });

  it("yanlış parolada hiçbir şey olmaz", () => {
    expect(decide(flag, wrong, "none")).toBe("none");
  });

  it("bayrak okunamazsa (ağ yok) hiçbir şey değişmez", () => {
    expect(decide(null, null, "none")).toBe("none");
    expect(decide(null, null, "tamam")).toBe("none");
  });

  it("silme zaten bittiyse tekrar silinmez", () => {
    expect(decide(flag, KOD_SHA256, "tamam")).toBe("none");
  });

  it("yarım kalan silme ağ olmadan da tamamlanır", () => {
    expect(decide(null, null, "bekliyor")).toBe("wipe");
    expect(decide(flag, wrong, "bekliyor")).toBe("wipe");
  });

  it("kilitliyken parola kalkarsa kilit açılır", () => {
    expect(decide(flag, wrong, "tamam")).toBe("unlock");
  });
});
