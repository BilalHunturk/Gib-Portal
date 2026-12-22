jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));

import { GibDocument } from "../../../models/gibDocument";
import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { findNewDraft } from "../draftResolver";
import { GibClient } from "../gibClient";
import { GibConnectionError } from "../gibErrors";
import { DraftUncertainError, DuplicateInvoiceError, GibInvoiceService } from "../gibInvoiceService";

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

describe("çift fatura koruması", () => {
  const slow = () => new GibConnectionError("GİB zamanında cevap vermedi.");

  it("aynı gün aynı alıcıya fatura varsa göndermeden sorar; istenirse oluşturur", async () => {
    const { service, dispatch } = setup([[doc("a", "12345678901")]]);
    await expect(service.createInvoiceDraft(input)).rejects.toMatchObject({
      name: "DuplicateInvoiceError",
      existing: [{ ettn: "a" }],
    });
    expect(dispatch).not.toHaveBeenCalled();

    const again = setup([[doc("a", "12345678901")], [doc("a", "12345678901"), doc("b", "12345678901")]]);
    const result = await again.service.createInvoiceDraft(input, { allowDuplicate: true });
    expect(result.document?.ettn).toBe("b");
  });

  it("silinmiş fatura ve başka alıcı uyarı vermez", async () => {
    const deleted = { ...doc("a", "12345678901"), onayDurumu: "Silinmiş" };
    const { service, dispatch } = setup([[deleted, doc("c", "99999999999")]]);
    await service.createInvoiceDraft(input);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("ortak 11111111111 numarasında ada da bakar", async () => {
    const anonymous = { ...input, vknTckn: "11111111111" };
    const other = { ...doc("a", "11111111111"), alici: "Mehmet Kaya" };
    const same = { ...doc("b", "11111111111"), alici: "AYŞE  YILMAZ" };
    await expect(setup([[other]]).service.createInvoiceDraft(anonymous)).resolves.toMatchObject({ success: true });
    await expect(setup([[same]]).service.createInvoiceDraft(anonymous)).rejects.toBeInstanceOf(DuplicateInvoiceError);
  });

  it("GİB cevap vermese de listede oluşan taslağı bulur, ikinci kez göndermez", async () => {
    const { service, dispatch } = setup([[], [], [doc("new", "12345678901")]]);
    dispatch.mockRejectedValue(slow());
    const result = await service.createInvoiceDraft(input);
    expect(result.document?.ettn).toBe("new");
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("oluşup oluşmadığı anlaşılamazsa 'oluşmadı' demez", async () => {
    const { service, dispatch } = setup([[], [], slow()]);
    dispatch.mockRejectedValue(slow());
    await expect(service.createInvoiceDraft(input)).rejects.toBeInstanceOf(DraftUncertainError);
  });

  it("önceki liste yokken eski faturayı yeni oluşan sanmaz", async () => {
    const { service, dispatch } = setup([new Error("okunamadı"), [doc("eski", "12345678901")]]);
    dispatch.mockRejectedValue(slow());
    await expect(service.createInvoiceDraft(input)).rejects.toBeInstanceOf(DraftUncertainError);
  });

  it("GİB baştan cevap vermiyorsa hiçbir şey göndermez", async () => {
    const { service, dispatch } = setup([slow()]);
    await expect(service.createInvoiceDraft(input)).rejects.toThrow("taslak oluşmadı");
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("gönderim sürerken ikincisi başlamaz, bitince başlar", async () => {
    const { service, dispatch } = setup([[]]);
    let answer!: (value: unknown) => void;
    dispatch.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)) as any);
    const first = service.createInvoiceDraft(input);
    await expect(service.createInvoiceDraft(input)).rejects.toThrow("hâlâ GİB'e gönderiliyor");
    expect(dispatch).toHaveBeenCalledTimes(1);
    answer(SUCCESS);
    await first;
    await expect(service.createInvoiceDraft(input)).resolves.toMatchObject({ success: true });
  });
});

describe("GibInvoiceService.updateInvoiceDraft", () => {
  const detail = {
    faturaUuid: "a",
    belgeNumarasi: "GIB2026000000001",
    faturaTarihi: "08/11/2026",
    saat: "09:15:00",
    fax: "0362",
    ozelAlan: "korunur",
  };

  it("aynı ETTN, numara, tarih ve gizli alanlarla günceller; sonucu doğrular", async () => {
    const { service, dispatch, lister } = setup([[doc("a"), doc("b")]]);
    dispatch.mockImplementation(async (cmd: string) =>
      cmd === "EARSIV_PORTAL_FATURA_GETIR" ? { data: { odenecekTutar: 120 } } : (SUCCESS as any)
    );

    const result = await service.updateInvoiceDraft(input, detail);

    expect(lister).toHaveBeenCalledWith("08/11/2026");
    expect(dispatch.mock.calls[0][0]).toBe("EARSIV_PORTAL_FATURA_OLUSTUR");
    expect(dispatch.mock.calls[0][2]).toMatchObject({ ...detail, odenecekTutar: 120, aliciAdi: "Ayşe" });
    expect(result).toMatchObject({ verified: true, document: { ettn: "a", tutar: "120.00" } });
  });

  it("GİB'deki tutar farklıysa doğrulanmış saymaz", async () => {
    const { service, dispatch } = setup([[doc("a")]]);
    dispatch.mockImplementation(async (cmd: string) =>
      cmd === "EARSIV_PORTAL_FATURA_GETIR" ? { data: { odenecekTutar: 100 } } : (SUCCESS as any)
    );
    expect((await service.updateInvoiceDraft(input, detail)).verified).toBe(false);
  });

  it.each([
    ["onaylanmışsa", [{ ...doc("a"), onayDurumu: "Onaylandı" }], detail],
    ["listede yoksa", [doc("b")], detail],
    ["durum okunamazsa", new Error("ağ"), detail],
    ["belge numarası yoksa", [doc("a")], { ...detail, belgeNumarasi: "" }],
  ])("%s GİB'e hiçbir şey göndermez", async (_ad, list, d) => {
    const { service, dispatch } = setup([list as any]);
    await expect(service.updateInvoiceDraft(input, d)).rejects.toThrow();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
