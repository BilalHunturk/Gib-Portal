import { mapGibInvoiceDetailToSavedBuyer } from "../gibInvoiceMapper";
import { matchesBuyerQuery } from "../buyerMapper";

describe("mapGibInvoiceDetailToSavedBuyer", () => {
  it("kurumsal GİB fatura detayını alıcı ve kalem şablonuna dönüştürür", () => {
    const buyer = mapGibInvoiceDetailToSavedBuyer({
      vknTckn: "1234567890",
      aliciUnvan: "AMİSOS HOTEL TURİZM LTD. ŞTİ.",
      vergiDairesi: "GAZİLER",
      bulvarcaddesokak: "Atatürk Bulvarı No:12",
      mahalleSemtIlce: "İlkadım",
      sehir: "Samsun",
      ulke: "Türkiye",
      not: "Aylık periyodik ilaçlama",
      faturaTipi: "SATIS",
      paraBirimi: "TRY",
      dovzTLkur: "0",
      malHizmetTable: [
        {
          malHizmet: "İlaçlama hizmeti",
          miktar: 1,
          birim: "C62",
          birimFiyat: 2500,
          kdvOrani: 20,
          vergiCesidi: "",
          iskontoArttm: "İskonto",
          iskontoOrani: 0,
          iskontoNedeni: "",
        },
      ],
    });

    expect(buyer.type).toBe("corporate");
    expect(buyer.vknTckn).toBe("1234567890");
    expect(buyer.aliciUnvan).toBe("AMİSOS HOTEL TURİZM LTD. ŞTİ.");
    expect(buyer.adres).toBe("Atatürk Bulvarı No:12");
    expect(buyer.lastInvoice?.note).toBe("Aylık periyodik ilaçlama");
    expect(buyer.lastInvoice?.lines).toHaveLength(1);
    expect(buyer.lastInvoice?.lines[0]).toMatchObject({
      malHizmet: "İlaçlama hizmeti",
      miktar: "1",
      birimFiyat: "2500",
      kdvOrani: "20",
    });
  });

  it("eski tutarın yazıyla gösterimini nottan çıkarır, ondalıkları Türkçe yazar", () => {
    const buyer = mapGibInvoiceDetailToSavedBuyer({
      vknTckn: "1111111111",
      aliciUnvan: "TEST ALICI LTD ŞTİ",
      not: "Yalnız;bindörtyüzseksenbirtürklirasıkırkkuruş\nKasım ayı ilaçlaması",
      malHizmetTable: [{ malHizmet: "İlaçlama", miktar: 1.5, birimFiyat: "0.125", kdvOrani: 20 }],
    });
    expect(buyer.lastInvoice?.note).toBe("Kasım ayı ilaçlaması");
    expect(buyer.lastInvoice?.lines[0]).toMatchObject({ miktar: "1,5", birimFiyat: "0,125" });

    const onlyAmount = mapGibInvoiceDetailToSavedBuyer({
      vknTckn: "1111111111",
      aliciUnvan: "X",
      not: "Yalnız;yüztürklirası",
      malHizmetTable: [{ malHizmet: "A", birimFiyat: 100 }],
    });
    expect(onlyAmount.lastInvoice?.note).toBe("");
  });

  it("Tekrar Kes'te uygulamanın eklediği banka satırlarını da ayıklar", () => {
    const buyer = mapGibInvoiceDetailToSavedBuyer({
      vknTckn: "1111111111",
      aliciUnvan: "X",
      not:
        "Yalnız;yüztürklirası\nIBAN: TR33 0006 1005 1978 6457 8413 26\n" +
        "Hesap Sahibi: Mehmet ÖRNEK\nBanka: Ziraat Bankası\nKasım ayı ilaçlaması",
      malHizmetTable: [{ malHizmet: "A", birimFiyat: 100 }],
    });
    expect(buyer.lastInvoice?.note).toBe("Kasım ayı ilaçlaması");
  });

  it("şahıs GİB fatura detayını doğru eşler", () => {
    const buyer = mapGibInvoiceDetailToSavedBuyer({
      vknTckn: "12345678901",
      aliciAdi: "Işık",
      aliciSoyadi: "Yılmaz",
      bulvarcaddesokak: "Cumhuriyet Cad.",
      malHizmetTable: [],
    });

    expect(buyer.type).toBe("person");
    expect(buyer.displayName).toBe("Işık Yılmaz");
    expect(buyer.aliciAdi).toBe("Işık");
    expect(buyer.aliciSoyadi).toBe("Yılmaz");
    expect(buyer.lastInvoice).toBeNull();
  });
});

describe("matchesBuyerQuery", () => {
  const buyer = mapGibInvoiceDetailToSavedBuyer({
    vknTckn: "9876543210",
    aliciUnvan: "İSTANBUL IŞIK GIDA ŞTİ.",
    malHizmetTable: [],
  });

  it("Türkçe büyük/küçük harf duyarsız eşleştirir", () => {
    expect(matchesBuyerQuery(buyer, "istanbul")).toBe(true);
    expect(matchesBuyerQuery(buyer, "ışık")).toBe(true);
    expect(matchesBuyerQuery(buyer, "IŞIK")).toBe(true);
    expect(matchesBuyerQuery(buyer, "98765")).toBe(true);
    expect(matchesBuyerQuery(buyer, "ankara")).toBe(false);
  });
});

it("satırda gizli duran ek vergiyi (V9015Orani) bildirir, sıfır olanı saymaz", () => {
  const code = (row: object) =>
    mapGibInvoiceDetailToSavedBuyer({ vknTckn: "1234567890", malHizmetTable: [{ malHizmet: "x", ...row }] }).lastInvoice!.lines[0].vergiCesidi;
  expect(code({ V9015Orani: 90 })).toBe("9015");
  expect(code({ V0021Orani: 0, V0015Orani: 20, vergiCesidi: "0" })).toBe("");
});
