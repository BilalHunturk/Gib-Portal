jest.mock("expo-print", () => ({ printToFileAsync: jest.fn() }));

import * as Print from "expo-print";

import { printToPdf } from "../printPdf";

const print = Print.printToFileAsync as jest.Mock;
const never = () => new Promise(() => {});

beforeEach(() => {
  jest.useFakeTimers();
  print.mockReset();
});
afterEach(() => jest.useRealTimers());

it("cevap gelince tek istekle biter", async () => {
  print.mockResolvedValue({ uri: "a.pdf" });
  await expect(printToPdf({ html: "x" })).resolves.toEqual({ uri: "a.pdf" });
  expect(print).toHaveBeenCalledTimes(1);
});

it("cevapsız kalan istek yeniden denenir", async () => {
  print.mockImplementationOnce(never).mockResolvedValueOnce({ uri: "b.pdf" });
  const result = printToPdf({ html: "x" });
  await jest.advanceTimersByTimeAsync(5000);
  await expect(result).resolves.toEqual({ uri: "b.pdf" });
  expect(print).toHaveBeenCalledTimes(2);
});

it("yalnız yavaş olan ilk istek de kabul edilir", async () => {
  print
    .mockImplementationOnce(() => new Promise((r) => setTimeout(() => r({ uri: "yavas.pdf" }), 7000)))
    .mockImplementation(never);
  const result = printToPdf({ html: "x" });
  await jest.advanceTimersByTimeAsync(7000);
  await expect(result).resolves.toEqual({ uri: "yavas.pdf" });
});

it("gerçek hata hemen bildirilir, sonsuza dek beklenmez", async () => {
  print.mockRejectedValueOnce(new Error("bozuk"));
  await expect(printToPdf({ html: "x" })).rejects.toThrow("bozuk");

  print.mockImplementation(never);
  const stuck = expect(printToPdf({ html: "x" })).rejects.toThrow("PDF hazırlanamadı");
  await jest.advanceTimersByTimeAsync(40_000);
  await stuck;
  expect(print).toHaveBeenCalledTimes(4);
});
