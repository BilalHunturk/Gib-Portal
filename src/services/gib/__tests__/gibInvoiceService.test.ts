jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));

import { GibDocument } from "../../../models/gibDocument";
import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { findNewDraft } from "../draftResolver";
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

function doc(ettn: string, aliciVknTckn = ""): GibDocument {
  return {
    ettn,
    belgeNo: "",
    alici: "",
    aliciVknTckn,
    tarih: "09/11/2026",
    tutar: "",
    onayDurumu: "Onaylanmadı",
    belgeTuru: "FATURA",
    raw: null,
  };
}

const SUCCESS = { data: "Faturanız başarıyla oluşturulmuştur." };

function setup(lists: Array<GibDocument[] | Error>, response: unknown = SUCCESS) {
  const client = new GibClient();
  const dispatch = jest.spyOn(client, "dispatch").mockResolvedValue(response as any);
  const lister = jest.fn(async () => {
    const next = lists.length > 1 ? lists.shift()! : lists[0];
    if (next instanceof Error) throw next;
    return next;
  });
  const service = new GibInvoiceService(client, lister, async () => {});
  return { service, dispatch, lister };
}

describe("findNewDraft", () => {
  const before = [doc("a", "12345678901")];

  it("önceki listede olmayan tek belgeyi bulur", () => {
    const result = findNewDraft(before, [...before, doc("b", "12345678901")], "12345678901");
    expect(result).toEqual({ status: "found", document: doc("b", "12345678901") });
  });

  it("farklı alıcıya ait yeni belgeyi saymaz", () => {
    const result = findNewDraft(before, [...before, doc("b", "99999999999")], "12345678901");
    expect(result.status).toBe("not_found");
  });

  it("listede VKN yoksa yeni olması yeterli", () => {
    const result = findNewDraft([doc("a")], [doc("a"), doc("b")], "12345678901");
    expect(result.status).toBe("found");
  });

  it("birden fazla yeni belge varsa belirsiz der", () => {
    const result = findNewDraft(before, [...before, doc("b"), doc("c")], "12345678901");
    expect(result.status).toBe("ambiguous");
  });

  it("önceki liste yoksa sadece kesin VKN eşleşmesine güvenir", () => {
    expect(findNewDraft(null, [doc("b")], "12345678901").status).toBe("not_found");
    expect(findNewDraft(null, [doc("b", "12345678901")], "12345678901").status).toBe("found");
  });
});

describe("GibInvoiceService.createInvoiceDraft", () => {
  it("faturaUuid'yi boş gönderir ve yeni taslağı listeden bulur", async () => {
    const { service, dispatch, lister } = setup([[doc("a")], [doc("a"), doc("new")]]);

    const result = await service.createInvoiceDraft(input);

    expect(dispatch.mock.calls[0][0]).toBe("EARSIV_PORTAL_FATURA_OLUSTUR");
    expect(dispatch.mock.calls[0][2].faturaUuid).toBe("");
    expect(lister).toHaveBeenCalledWith("09/11/2026");
    expect(result.document?.ettn).toBe("new");
    expect(result.document?.tutar).toBe("120.00");
  });

  it("yeni belge listede gecikmeli görünürse tekrar dener", async () => {
    const { service, lister } = setup([[doc("a")], [doc("a")], [doc("a"), doc("new")]]);

    const result = await service.createInvoiceDraft(input);

    expect(result.document?.ettn).toBe("new");
    expect(lister).toHaveBeenCalledTimes(3);
  });

  it("eşleşme belirsizse belge döndürmez ama başarılı sayar", async () => {
    const { service } = setup([[doc("a")], [doc("a"), doc("x"), doc("y")]]);

    const result = await service.createInvoiceDraft(input);

    expect(result.success).toBe(true);
    expect(result.document).toBeNull();
  });

  it("önceki liste alınamazsa yine oluşturur", async () => {
    const { service, dispatch } = setup([
      new Error("ağ hatası"),
      [doc("new", "12345678901")],
    ]);

    const result = await service.createInvoiceDraft(input);

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(result.document?.ettn).toBe("new");
  });

  it("başarı mesajı yoksa hata fırlatır", async () => {
    const { service } = setup([[]], { data: "Beklenmeyen cevap" });

    await expect(service.createInvoiceDraft(input)).rejects.toThrow("Beklenmeyen cevap");
  });
});
