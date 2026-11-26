import { GibDocument } from "../../../models/gibDocument";
import { GibCancelService } from "../gibCancelService";
import { GibClient } from "../gibClient";

function makeDoc(partial: Partial<GibDocument>): GibDocument {
  return {
    ettn: "11111111-2222-3333-4444-555555555555",
    belgeNo: "GIB2026000000001",
    alici: "AMİSOS HOTEL LTD",
    aliciVknTckn: "1234567890",
    tarih: "26-11-2026",
    tutar: "1500.00",
    onayDurumu: "Onaylanmadı",
    belgeTuru: "FATURA",
    raw: {
      ettn: "11111111-2222-3333-4444-555555555555",
      belgeTuru: "FATURA",
      belgeNumarasi: "GIB2026000000001",
    },
    ...partial,
  };
}

function mockClient(response: any) {
  const dispatch = jest.fn().mockResolvedValue(response);
  return { client: { dispatch } as unknown as GibClient, dispatch };
}

describe("GibCancelService", () => {
  describe("deleteDraftInvoice", () => {
    it("taslak faturayı EARSIV_PORTAL_FATURA_SIL ile siler", async () => {
      const { client, dispatch } = mockClient({ data: "1 fatura başarıyla silindi." });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Onaylanmadı" });

      const result = await service.deleteDraftInvoice(doc, "Hatalı tutar");

      expect(result.mode).toBe("draft_deleted");
      expect(result.message).toContain("silindi");
      expect(dispatch).toHaveBeenCalledWith(
        "EARSIV_PORTAL_FATURA_SIL",
        "RG_TASLAKLAR",
        {
          silinecekler: [doc.raw],
          aciklama: "Hatalı tutar",
        },
        { retryOnSessionExpired: false }
      );
    });

    it("onaylı faturayı doğrudan silmeyi reddeder", async () => {
      const { client, dispatch } = mockClient({ data: "" });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      await expect(service.deleteDraftInvoice(doc, "Test")).rejects.toThrow(/iptal talebi/i);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it("zaten silinmiş belgeyi tekrar silmeyi reddeder", async () => {
      const { client, dispatch } = mockClient({ data: "" });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Silinmiş" });

      await expect(service.deleteDraftInvoice(doc, "Test")).rejects.toThrow(/zaten/i);
      expect(dispatch).not.toHaveBeenCalled();
    });
  });

  describe("createCancellationRequest", () => {
    it("onaylı fatura için EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR çağırır", async () => {
      const { client, dispatch } = mockClient({
        data: "İptal talebiniz başarıyla oluşturulmuştur.",
      });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      const result = await service.createCancellationRequest(doc, "Yanlış alıcı bilgisi");

      expect(result.mode).toBe("cancellation_requested");
      expect(dispatch).toHaveBeenCalledWith(
        "EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR",
        "RG_TASLAKLAR",
        {
          ettn: doc.ettn,
          onayDurumu: "Onaylandı",
          belgeTuru: "FATURA",
          talepAciklama: "Yanlış alıcı bilgisi",
        },
        { retryOnSessionExpired: false }
      );
    });

    it("onaylanmamış taslak için iptal talebi oluşturmayı reddeder", async () => {
      const { client, dispatch } = mockClient({ data: "" });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Onaylanmadı" });

      await expect(service.createCancellationRequest(doc, "Test")).rejects.toThrow(/onaylanmış/i);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it("açıklama boşsa hata fırlatır", async () => {
      const { client, dispatch } = mockClient({ data: "" });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      await expect(service.createCancellationRequest(doc, "   ")).rejects.toThrow(/açıklama/i);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it("GİB'den dönen süre doldu / hata metnini hata olarak fırlatır", async () => {
      const { client } = mockClient({
        data: "8 günlük iptal süresi dolduğu için işlem yapılamaz.",
      });
      const service = new GibCancelService(client);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      await expect(service.createCancellationRequest(doc, "Yanlış tutar")).rejects.toThrow(
        /yapılamaz/i
      );
    });
  });
});
