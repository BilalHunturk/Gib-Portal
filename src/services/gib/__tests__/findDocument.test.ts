import { GibClient } from "../gibClient";
import { GibDocumentService } from "../gibDocumentService";
import { GibPdfService } from "../gibPdfService";

jest.mock("expo-file-system/legacy", () => ({}));
jest.mock("../gibPdfService", () => ({ GibPdfService: jest.fn() }));

const find = (data: unknown) => {
  const client = { dispatch: jest.fn().mockResolvedValue({ data }) } as unknown as GibClient;
  return new GibDocumentService(client, {} as GibPdfService).findDocument("E-1", "29/12/2026");
};

it("belgeyi bulur, listede yoksa null verir", async () => {
  await expect(find([{ ettn: "E-1", onayDurumu: "Silinmiş" }])).resolves.toMatchObject({ onayDurumu: "Silinmiş" });
  await expect(find([])).resolves.toBeNull();
});

it.each([undefined, null, {}, "Sistem yoğun", ["Sistem yoğun"], [{ mesaj: "yoğun" }]])("liste gelmediyse 'belge yok' demez: %p", async (data) => {
  await expect(find(data)).rejects.toThrow();
});
