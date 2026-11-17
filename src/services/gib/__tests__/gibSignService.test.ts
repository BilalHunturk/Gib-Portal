jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));

import { GibDocument } from "../../../models/gibDocument";
import { GibClient } from "../gibClient";
import { GibApiError, GibSessionExpiredError } from "../gibErrors";
import { GibSignService, maskPhone, toSignPayload } from "../gibSignService";
import { toGibQueryDate } from "..";

function doc(ettn: string, onayDurumu = "Onaylanmadı"): GibDocument {
  return {
    ettn,
    belgeNo: "",
    alici: "",
    aliciVknTckn: "",
    tarih: "09-11-2026",
    tutar: "",
    onayDurumu,
    belgeTuru: "FATURA",
    raw: null,
  };
}

function setup(...responses: unknown[]) {
  const client = new GibClient();
  const dispatch = jest.spyOn(client, "dispatch");
  responses.forEach((r) =>
    r instanceof Error
      ? dispatch.mockRejectedValueOnce(r)
      : dispatch.mockResolvedValueOnce(r as any)
  );
  return { service: new GibSignService(client), dispatch };
}

describe("maskPhone", () => {
  it("son 4 haneyi gösterir", () => {
    expect(maskPhone("5321234567")).toBe("*** *** 45 67");
    expect(maskPhone("+90 (532) 123 45 67")).toBe("*** *** 45 67");
    expect(maskPhone("12")).toBe("***");
  });
});

describe("toGibQueryDate", () => {
  it.each([
    ["09-11-2026", "09/11/2026"],
    ["09.11.2026", "09/11/2026"],
    ["09/11/2026", "09/11/2026"],
    ["2026-11-09", "09/11/2026"],
    ["", null],
  ])("%p -> %p", (input, expected) => {
    expect(toGibQueryDate(input)).toBe(expected);
  });
});

describe("GibSignService.sendSmsCode", () => {
  it("telefonu sorgular, kodu gönderir ve oid döner", async () => {
    const { service, dispatch } = setup(
      { data: { telefon: "5321234567" } },
      { data: { oid: "OID-1" } }
    );

    await expect(service.sendSmsCode()).resolves.toEqual({
      oid: "OID-1",
      maskedPhone: "*** *** 45 67",
    });

    expect(dispatch.mock.calls[0].slice(0, 2)).toEqual([
      "EARSIV_PORTAL_TELEFONNO_SORGULA",
      "RG_SMSONAY",
    ]);
    expect(dispatch.mock.calls[1]).toEqual([
      "EARSIV_PORTAL_SMSSIFRE_GONDER",
      "RG_SMSONAY",
      { CEPTEL: "5321234567", KCEPTEL: false, TIP: "" },
    ]);
  });

  it("kayıtlı telefon yoksa açıklayıcı hata verir", async () => {
    const { service, dispatch } = setup({ data: {} });

    await expect(service.sendSmsCode()).rejects.toThrow(/kayıtlı cep telefonu/);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("oid dönmezse hata verir", async () => {
    const { service } = setup({ data: { telefon: "5321234567" } }, { data: {} });

    await expect(service.sendSmsCode()).rejects.toBeInstanceOf(GibApiError);
  });
});

describe("GibSignService.signWithSmsCode", () => {
  it("sadece taslakları imzalar, tekrar denemeyi kapatır", async () => {
    const { service, dispatch } = setup({ data: { sonuc: "1" } });

    await service.signWithSmsCode(" 123 456 ", "OID-1", [
      doc("a"),
      doc("b", "Onaylandı"),
    ]);

    const [cmd, page, payload, options] = dispatch.mock.calls[0];
    expect(cmd).toBe("0lhozfib5410mp");
    expect(page).toBe("RG_SMSONAY");
    expect(payload).toEqual({
      DATA: [{ belgeTuru: "FATURA", ettn: "a" }],
      SIFRE: "123456",
      OID: "OID-1",
      OPR: 1,
    });
    expect(options).toMatchObject({ retryOnSessionExpired: false });
  });

  it("sonuc 1 değilse hata verir", async () => {
    const { service } = setup({ data: { sonuc: "0", msg: "Hatalı kod" } });

    await expect(service.signWithSmsCode("111111", "OID", [doc("a")])).rejects.toThrow(
      "Hatalı kod"
    );
  });

  it("onaylanacak taslak yoksa GİB'e istek atmaz", async () => {
    const { service, dispatch } = setup();

    await expect(
      service.signWithSmsCode("111111", "OID", [doc("a", "Onaylandı")])
    ).rejects.toThrow(/taslak belge bulunamadı/);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("oturum hatasını aynen iletir", async () => {
    const { service } = setup(new GibSessionExpiredError());

    await expect(service.signWithSmsCode("111111", "OID", [doc("a")])).rejects.toBeInstanceOf(
      GibSessionExpiredError
    );
  });
});

describe("GibClient retryOnSessionExpired: false", () => {
  it("oturumu yeniler ama isteği tekrarlamaz", async () => {
    const axios = require("axios").default as { post: jest.Mock };
    axios.post.mockReset();
    axios.post.mockResolvedValue({
      data: { error: "1", messages: [{ text: "Oturum zamanaşımına uğradı" }] },
    });

    const client = new GibClient();
    const reauth = jest.fn(async () => {
      client.setToken("new");
      return true;
    });
    client.setToken("old");
    client.setReauthenticator(reauth);

    await expect(
      client.dispatch("0lhozfib5410mp", "RG_SMSONAY", {}, { retryOnSessionExpired: false })
    ).rejects.toBeInstanceOf(GibSessionExpiredError);

    expect(reauth).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledTimes(1);
  });
});

describe("GibService.approveWithSmsCode doğrulaması", () => {
  const { GibService } = require("..") as typeof import("..");
  const { GibDocumentService } = require("../gibDocumentService") as typeof import("../gibDocumentService");

  afterEach(() => jest.restoreAllMocks());

  function arrange(listResult: GibDocument[] | Error) {
    jest.spyOn(GibSignService.prototype, "signWithSmsCode").mockResolvedValue();
    const list = jest.spyOn(GibDocumentService.prototype, "getIssuedDocuments");
    if (listResult instanceof Error) list.mockRejectedValue(listResult);
    else list.mockResolvedValue(listResult);
    return { service: new GibService(), list };
  }

  it("GİB'den onaylı okununca confirmed döner", async () => {
    const { service, list } = arrange([doc("a", "Onaylandı")]);

    const result = await service.approveWithSmsCode("123456", "OID", [doc("a")]);

    expect(result.outcome).toBe("confirmed");
    expect(result.documents[0].onayDurumu).toBe("Onaylandı");
    expect(list).toHaveBeenCalledWith("09/11/2026", "09/11/2026");
  });

  it("başarılı dendiği halde hâlâ onaysızsa not_applied döner", async () => {
    const { service } = arrange([doc("a", "Onaylanmadı")]);

    const result = await service.approveWithSmsCode("123456", "OID", [doc("a")]);

    expect(result.outcome).toBe("not_applied");
    expect(result.documents[0].onayDurumu).toBe("Onaylanmadı");
  });

  it("durum okunamazsa unverified döner ve yerelde onaylı işaretler", async () => {
    const { service } = arrange(new Error("ağ"));

    const result = await service.approveWithSmsCode("123456", "OID", [doc("a")]);

    expect(result.outcome).toBe("unverified");
    expect(result.documents[0].onayDurumu).toBe("Onaylandı");
  });
});

describe("f/fatura uyumu", () => {
  const row = {
    ettn: "a",
    belgeNumarasi: "GIB2026000001715",
    aliciVknTckn: "1111111111",
    aliciUnvanAdSoyad: "TEST ALICI LTD ŞTİ",
    belgeTarihi: "09-11-2026",
    belgeTuru: "FATURA",
    onayDurumu: "Onaylanmadı",
  };

  it("DATA'ya liste satırının tamamını koyar", async () => {
    const { service, dispatch } = setup({ data: { sonuc: "1" } });

    await service.signWithSmsCode("123456", "OID", [{ ...doc("a"), raw: row }]);

    expect(dispatch.mock.calls[0][2].DATA).toEqual([row]);
  });

  it("satır yoksa veya başka belgeye aitse asgari biçime düşer", () => {
    expect(toSignPayload(doc("a"))).toEqual({ belgeTuru: "FATURA", ettn: "a" });
    expect(toSignPayload({ ...doc("b"), raw: row })).toEqual({ belgeTuru: "FATURA", ettn: "b" });
  });

  it("oid üst seviyede gelirse onu kullanır", async () => {
    const { service } = setup({ data: { telefon: "5321234567" } }, { oid: "TOP-OID" });

    await expect(service.sendSmsCode()).resolves.toMatchObject({ oid: "TOP-OID" });
  });
});

describe("SMS kodu biçimi", () => {
  it("harf içeren kodu büyük/küçük harfi koruyarak gönderir", async () => {
    const { service, dispatch } = setup({ data: { sonuc: "1" } });

    await service.signWithSmsCode(" aB3 xY9 ", "OID", [doc("a")]);

    expect(dispatch.mock.calls[0][2].SIFRE).toBe("aB3xY9");
  });
});
