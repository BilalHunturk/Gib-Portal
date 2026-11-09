jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));

import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { isUuid } from "../../../utils/uuid";
import { GibClient } from "../gibClient";
import { GibInvoiceService } from "../gibInvoiceService";

const input: InvoiceDraftInput = {
  vknTckn: "12345678901",
  aliciUnvan: "",
  aliciAdi: "Ayşe",
  aliciSoyadi: "Yılmaz",
  vergiDairesi: "Konak",
  adres: "Atatürk Cad. No:1",
  mahalleSemtIlce: "Alsancak",
  sehir: "İzmir",
  ulke: "Türkiye",
  tarih: "09/11/2026",
  saat: "10:00:00",
  lines: [{ malHizmet: "Hizmet", miktar: 1, birimFiyat: 100, kdvOrani: 20 }],
};

function setup(response: unknown) {
  const client = new GibClient();
  const dispatch = jest
    .spyOn(client, "dispatch")
    .mockResolvedValue(response as any);
  return { service: new GibInvoiceService(client), dispatch };
}

describe("GibInvoiceService.createInvoiceDraft", () => {
  it("ETTN üretir, payload'a koyar ve sonuçta döner", async () => {
    const { service, dispatch } = setup({
      data: "Faturanız başarıyla oluşturulmuştur.",
    });

    const result = await service.createInvoiceDraft(input);
    const payload = dispatch.mock.calls[0][2];

    expect(isUuid(result.ettn)).toBe(true);
    expect(payload.faturaUuid).toBe(result.ettn);
    expect(result.input.ettn).toBe(result.ettn);
    expect(dispatch.mock.calls[0][0]).toBe("EARSIV_PORTAL_FATURA_OLUSTUR");
  });

  it("verilen ETTN'yi korur", async () => {
    const { service, dispatch } = setup({ data: "Başarıyla oluşturuldu" });
    const ettn = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";

    const result = await service.createInvoiceDraft({ ...input, ettn });

    expect(result.ettn).toBe(ettn);
    expect(dispatch.mock.calls[0][2].faturaUuid).toBe(ettn);
  });

  it("başarı mesajı yoksa hata fırlatır", async () => {
    const { service } = setup({ data: "Beklenmeyen cevap" });

    await expect(service.createInvoiceDraft(input)).rejects.toThrow(
      "Beklenmeyen cevap"
    );
  });
});
