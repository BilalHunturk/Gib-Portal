import { formatTrMoney, parseTrNumber } from "../money";

describe("parseTrNumber", () => {
  it.each([
    ["1250", 1250],
    ["1.250", 1250],
    ["1.250,50", 1250.5],
    ["12,5", 12.5],
    ["12.5", 12.5],
    ["12.50", 12.5],
    ["0.5", 0.5],
    ["0,5", 0.5],
    ["1.000.000", 1000000],
    ["1.000.000,25", 1000000.25],
    ["₺ 99,90", 99.9],
    ["99,90 TL", 99.9],
    [" 7 ", 7],
    ["20", 20],
    ["10,", 10],
  ])("%p -> %p", (input, expected) => {
    expect(parseTrNumber(input)).toBe(expected);
  });

  it.each(["", "abc", "1,2,3", "1.2.3", "12.34.5", "1.25,5.0", "--1"])(
    "%p geçersiz",
    (input) => {
      expect(parseTrNumber(input)).toBeNull();
    }
  );
});

describe("formatTrMoney", () => {
  it.each([
    [0, "0,00"],
    [5, "5,00"],
    [120, "120,00"],
    [1250.5, "1.250,50"],
    [1000000, "1.000.000,00"],
    [0.1 + 0.2, "0,30"],
    [-20, "-20,00"],
    [Number.NaN, "0,00"],
  ])("%p -> %p", (input, expected) => {
    expect(formatTrMoney(input)).toBe(expected);
  });
});
