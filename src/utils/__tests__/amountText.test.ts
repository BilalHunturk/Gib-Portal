import { amountToTurkishLiraText, numberToTurkishText } from "../amountText";

describe("numberToTurkishText", () => {
  it.each([
    [0, "sıfır"],
    [1, "bir"],
    [10, "on"],
    [100, "yüz"],
    [101, "yüzbir"],
    [999, "dokuzyüzdoksandokuz"],
    [1000, "bin"],
    [1001, "binbir"],
    [2500, "ikibinbeşyüz"],
    [1_000_000, "birmilyon"],
    [1_250_000, "birmilyonikiyüzellibin"],
  ])("%d -> %s", (value, expected) => {
    expect(numberToTurkishText(value)).toBe(expected);
  });
});

describe("amountToTurkishLiraText", () => {
  it("kuruşsuz tutar", () => {
    expect(amountToTurkishLiraText(240)).toBe("Yalnız;ikiyüzkırktürklirası");
  });

  it("kuruşlu tutar", () => {
    expect(amountToTurkishLiraText(1234.56)).toBe(
      "Yalnız;binikiyüzotuzdörttürklirasıellialtıkuruş"
    );
  });

  it("float artığı kuruşları doğru yuvarlar", () => {
    expect(amountToTurkishLiraText(0.1 + 0.2)).toBe(
      "Yalnız;sıfırtürklirasıotuzkuruş"
    );
  });
});
