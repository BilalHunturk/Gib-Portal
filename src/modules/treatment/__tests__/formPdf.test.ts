jest.mock("expo-print", () => ({
  printToFileAsync: jest.fn(async () => ({ uri: "file:///cache/print.pdf" })),
}));

jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  getInfoAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
  moveAsync: jest.fn(async () => undefined),
}));

import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";

import { ensureFormPdf } from "../formPdf";
import type { FirmProfile, TreatmentForm } from "../treatment.types";

const profile = { firmaAdi: "F", adres: "", mesulMudur: "", uygulayicilar: "", telefon: "", izinTarihi: "", izinSayisi: "", ekipSorumlusu: "" } as FirmProfile;
const form = {
  id: "f",
  status: "signed",
  formNo: "2026-0001",
  musteriAdi: "ŞAHİN GIDA",
  uygulamaSekilleri: [],
  biocides: [],
  tarih: "2026-11-20",
  yerTuru: "isyeri",
  oneriler: "",
  pdfPath: "file:///docs/treatment/old.pdf",
} as unknown as TreatmentForm;

describe("ensureFormPdf", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns the stored PDF when the file still exists", async () => {
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValueOnce({ exists: true });
    await expect(ensureFormPdf(form, profile)).resolves.toBe("file:///docs/treatment/old.pdf");
    expect(Print.printToFileAsync).not.toHaveBeenCalled();
  });

  it("regenerates a missing PDF", async () => {
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValueOnce({ exists: false });
    const path = await ensureFormPdf(form, profile);
    expect(Print.printToFileAsync).toHaveBeenCalledTimes(1);
    expect(path).toBe("file:///docs/treatment/Ilaclama-2026-0001-SAHIN_GIDA.pdf");
  });
});
