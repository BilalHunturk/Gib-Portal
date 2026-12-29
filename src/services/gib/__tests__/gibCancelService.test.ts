import { GibDocument } from "../../../models/gibDocument";
import { GibCancelService } from "../gibCancelService";
import { GibClient } from "../gibClient";
import { GibConnectionError } from "../gibErrors";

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

/** İşlemden sonra GİB listesinde görülen hal: null = listede yok, hata = okunamadı. */
const read = jest.fn();
const stillThere = () => read.mockResolvedValue(makeDoc({}));
const unreadable = () => read.mockRejectedValue(new Error("ağ yok"));

beforeEach(() => read.mockReset().mockResolvedValue(null));

describe("GibCancelService", () => {
  describe("deleteDraftInvoice", () => {
    it("taslak faturayı EARSIV_PORTAL_FATURA_SIL ile siler", async () => {
      const { client, dispatch } = mockClient({ data: "1 fatura başarıyla silindi." });
      const service = new GibCancelService(client, read);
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
      const service = new GibCancelService(client, read);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      await expect(service.deleteDraftInvoice(doc, "Test")).rejects.toThrow(/iptal talebi/i);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it("zaten silinmiş belgeyi tekrar silmeyi reddeder", async () => {
      const { client, dispatch } = mockClient({ data: "" });
      const service = new GibCancelService(client, read);
      const doc = makeDoc({ onayDurumu: "Silinmiş" });

      await expect(service.deleteDraftInvoice(doc, "Test")).rejects.toThrow(/zaten/i);
      expect(dispatch).not.toHaveBeenCalled();
    });
  });

  describe("silme sonucu", () => {
    const remove = (data: unknown) =>
      new GibCancelService(mockClient({ data }).client, read).deleteDraftInvoice(makeDoc({}), "Hatalı tutar");

    it.each(["1 adet belge silinemedi.", "Silme işlemi başarısız.", "0 fatura silindi.", "Belge bulunamadı."])(
      "GİB'in ret cevabını hata olarak gösterir: %s",
      async (text) => {
        await expect(remove(text)).rejects.toThrow(text);
      }
    );

    it("GİB 'silindi' dese de taslak listede duruyorsa silinmiş saymaz", async () => {
      stillThere();
      await expect(remove("1 fatura başarıyla silindi.")).rejects.toThrow(/hâlâ duruyor/);
    });

    it("cevap anlaşılmazsa listeye bakar", async () => {
      await expect(remove("1")).resolves.toMatchObject({ mode: "draft_deleted" });
      read.mockResolvedValue(makeDoc({ onayDurumu: "Silinmiş" }));
      await expect(remove("")).resolves.toMatchObject({ mode: "draft_deleted" });
      stillThere();
      await expect(remove("")).rejects.toThrow(/hâlâ duruyor/);
    });

    it("liste okunamazsa yalnızca açık cevaba güvenir", async () => {
      unreadable();
      await expect(remove("1 fatura başarıyla silindi.")).resolves.toMatchObject({ mode: "draft_deleted" });
      await expect(remove("1")).rejects.toThrow(/anlaşılamadı/);
    });

    it("cevap gelmezse listeye bakar", async () => {
      const dispatch = jest.fn().mockRejectedValue(new GibConnectionError("zaman aşımı"));
      const service = new GibCancelService({ dispatch } as unknown as GibClient, read);
      await expect(service.deleteDraftInvoice(makeDoc({}), "x")).resolves.toMatchObject({ mode: "draft_deleted" });
      stillThere();
      await expect(service.deleteDraftInvoice(makeDoc({}), "x")).rejects.toThrow(/belli değil/);
    });
  });

  describe("iptal talebi sonucu", () => {
    const approved = makeDoc({ onayDurumu: "Onaylandı" });
    const request = (data: unknown) =>
      new GibCancelService(mockClient({ data }).client, read).createCancellationRequest(approved, "Yanlış tutar");

    it.each([
      "İptal talebi oluşturulamadı.",
      "Talebiniz reddedildi.",
      "Bu fatura daha önce onaylanmamıştır.",
      "Fatura alıcıya iletildiğinden iptal edilmesi mümkün değildir.",
      "İptal talebi gönderildiği tarihte 8 gün aşıldığından işlem yapılması mümkün değildir.",
      "Silinmiş belge için iptal talebi oluşturulması mümkün değildir.",
      "0 başarılı, 1 hatalı işlem",
      "Zaten itiraz talebi oluşturulmuştur.",
      "Fatura alıcıya iletilmiştir. Bu nedenle iptal talebi oluşturulamaz.",
      "İsteğiniz alındı. Talep oluşturulamadı.",
      "Yetkiniz bulunmamaktadır.",
      "8 günlük süre geçmiştir.",
      "İşlem gerçekleştirilemiyor.",
    ])("GİB'in ret cevabını hata olarak gösterir: %s", async (text) => {
      await expect(request(text)).rejects.toThrow(text);
    });

    it.each([
      "İptal talebiniz oluşturuldu.",
      "TALEBİNİZ ALINMIŞTIR",
      "İptal talebi karşı tarafa iletilmiştir.",
      "İptal talebiniz oluşturuldu. Alıcı tarafından reddedilirse fatura geçerliliğini korur.",
      "İptal talebiniz iletilmiştir. Alıcı onaylamazsa fatura iptal edilmez.",
      // İlk denemenin cevabı gelmemişse talep GİB'de zaten vardır.
      "Bu fatura için daha önce iptal talebi oluşturulmuştur.",
      "İptal talebi zaten mevcut.",
      "İptal talebi oluşturuldu (Talep No: 12345)",
      "İşlem başarıyla tamamlandı.",
    ])(
      "kabul cevabını başarı sayar: %s",
      async (text) => {
        await expect(request(text)).resolves.toMatchObject({ mode: "cancellation_requested", message: text });
      }
    );

    it.each([
      "Talebiniz alındı. 8 günlük süre geçtiğinden işlem yapılamaz.",
      "8 günlük itiraz süresi tamamlanmıştır.",
      "Fatura alıcı tarafından kabul edilmiştir.",
      "Faturaya alıcı tarafından itiraz edilmiştir.",
      "Talebiniz iptal edildi.",
      "Başarıyla onaylanmış faturalar için talep 8 gün içinde yapılır.",
    ])("talebin oluştuğunu söylemeyen cevabı başarı saymaz: %s", async (text) => {
      await expect(request(text)).rejects.toThrow(/anlaşılamadı/);
    });

    it("anlaşılmayan ya da boş cevabı başarı saymaz, listede iptal görünüyorsa sayar", async () => {
      read.mockResolvedValue(approved);
      await expect(request("İşlem kodu 14")).rejects.toThrow(/İşlem kodu 14[^]*anlaşılamadı/);
      await expect(request("")).rejects.toThrow(/anlaşılamadı/);
      await expect(request("Bu fatura GİB sisteminden silinmiştir.")).rejects.toThrow(/anlaşılamadı/);
      read.mockResolvedValue(makeDoc({ onayDurumu: "İptal Talebi Oluşturuldu" }));
      await expect(request("")).resolves.toMatchObject({ mode: "cancellation_requested" });
    });
  });

  describe("createCancellationRequest", () => {
    it("onaylı fatura için EARSIV_PORTAL_IPTAL_TALEBI_OLUSTUR çağırır", async () => {
      const { client, dispatch } = mockClient({
        data: "İptal talebiniz başarıyla oluşturulmuştur.",
      });
      const service = new GibCancelService(client, read);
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
      const service = new GibCancelService(client, read);
      const doc = makeDoc({ onayDurumu: "Onaylanmadı" });

      await expect(service.createCancellationRequest(doc, "Test")).rejects.toThrow(/onaylanmış/i);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it("açıklama boşsa hata fırlatır", async () => {
      const { client, dispatch } = mockClient({ data: "" });
      const service = new GibCancelService(client, read);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      await expect(service.createCancellationRequest(doc, "   ")).rejects.toThrow(/açıklama/i);
      expect(dispatch).not.toHaveBeenCalled();
    });

    it("GİB'den dönen süre doldu / hata metnini hata olarak fırlatır", async () => {
      const { client } = mockClient({
        data: "8 günlük iptal süresi dolduğu için işlem yapılamaz.",
      });
      const service = new GibCancelService(client, read);
      const doc = makeDoc({ onayDurumu: "Onaylandı" });

      await expect(service.createCancellationRequest(doc, "Yanlış tutar")).rejects.toThrow(
        /yapılamaz/i
      );
    });
  });
});
