import {
  InvoiceDraftInput,
  buildInvoicePayload,
  calculateInvoiceLine,
  round2,
} from "../invoiceDraft";

const baseLine = {
  malHizmet: "Danışmanlık",
  miktar: 2,
  birimFiyat: 100,
  kdvOrani: 20,
};

function makeInput(lines: InvoiceDraftInput["lines"]): InvoiceDraftInput {
  return {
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
    lines,
  };
}

describe("round2", () => {
  it("float hatalarını 2 haneye yuvarlar", () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
  });
});

describe("calculateInvoiceLine", () => {
  it("iskontosuz satırı hesaplar", () => {
    const line = calculateInvoiceLine(baseLine);

    expect(line.fiyat).toBe(200);
    expect(line.iskontoTutari).toBe(0);
    expect(line.malHizmetTutari).toBe(200);
    expect(line.kdvTutari).toBe(40);
    expect(line.birim).toBe("C62");
    expect(line.iskontoArttm).toBe("İskonto");
  });

  it("yüzde iskontoyu matrahtan düşer", () => {
    const line = calculateInvoiceLine({ ...baseLine, iskontoOrani: 10 });

    expect(line.iskontoTutari).toBe(20);
    expect(line.malHizmetTutari).toBe(180);
    expect(line.kdvTutari).toBe(36);
  });

  it("artırımı matraha ekler", () => {
    const line = calculateInvoiceLine({
      ...baseLine,
      iskontoArttm: "Artırım",
      iskontoOrani: 10,
    });

    expect(line.iskontoTutari).toBe(20);
    expect(line.malHizmetTutari).toBe(220);
    expect(line.kdvTutari).toBe(44);
  });

  it("verilen iskonto tutarı oranın önüne geçer", () => {
    const line = calculateInvoiceLine({
      ...baseLine,
      iskontoOrani: 10,
      iskontoTutari: 5,
    });

    expect(line.iskontoTutari).toBe(5);
    expect(line.malHizmetTutari).toBe(195);
  });

  it("kuruşlu tutarlarda float hatası bırakmaz", () => {
    const line = calculateInvoiceLine({
      ...baseLine,
      miktar: 3,
      birimFiyat: 0.1,
    });

    expect(line.fiyat).toBe(0.3);
    expect(line.kdvTutari).toBe(0.06);
  });

  it("geçersiz sayıları 0 kabul eder", () => {
    const line = calculateInvoiceLine({ ...baseLine, miktar: Number.NaN });

    expect(line.fiyat).toBe(0);
    expect(line.kdvTutari).toBe(0);
  });
});

describe("buildInvoicePayload", () => {
  it("toplamları ve tutar yazısını üretir", () => {
    const payload = buildInvoicePayload(
      makeInput([
        { ...baseLine, iskontoOrani: 10 },
        { ...baseLine, iskontoArttm: "Artırım", iskontoOrani: 10 },
      ])
    );

    expect(payload.malhizmetToplamTutari).toBe(400);
    expect(payload.malHizmetToplamTutari).toBe(400);
    expect(payload.matrah).toBe(400);
    expect(payload.toplamIskonto).toBe(20);
    expect(payload.hesaplanankdv).toBe(80);
    expect(payload.vergilerToplami).toBe(80);
    expect(payload.vergilerDahilToplamTutar).toBe(480);
    expect(payload.odenecekTutar).toBe(480);
    expect(payload.not).toBe("Yalnız;dörtyüzseksentürklirası");
  });

  it("kullanıcı notunu tutar yazısının altına ekler", () => {
    const payload = buildInvoicePayload({
      ...makeInput([baseLine]),
      not: "  Ödeme 30 gün vadeli  ",
    });

    expect(payload.not).toBe("Yalnız;ikiyüzkırktürklirası\nÖdeme 30 gün vadeli");
  });

  it("banka bilgilerini tutar yazısının altına, kullanıcı notunun üstüne ekler", () => {
    const payload = buildInvoicePayload({
      ...makeInput([baseLine]),
      not: "Ödeme 30 gün vadeli",
      bankInfo: {
        iban: "TR330006100519786457841326",
        hesapSahibi: "Murat YAPICI",
        banka: "Ziraat Bankası",
      },
    });

    expect(payload.not).toBe(
      "Yalnız;ikiyüzkırktürklirası\n" +
        "IBAN: TR33 0006 1005 1978 6457 8413 26\n" +
        "Hesap Sahibi: Murat YAPICI\n" +
        "Banka: Ziraat Bankası\n" +
        "Ödeme 30 gün vadeli"
    );
  });

  it("alıcı ve varsayılan alanları eşler", () => {
    const payload = buildInvoicePayload(makeInput([baseLine]));

    expect(payload.vknTckn).toBe("12345678901");
    expect(payload.aliciAdi).toBe("Ayşe");
    expect(payload.bulvarcaddesokak).toBe("Atatürk Cad. No:1");
    expect(payload.paraBirimi).toBe("TRY");
    expect(payload.faturaTipi).toBe("SATIS");
    expect(payload.faturaTarihi).toBe("09/11/2026");
    expect(payload.malHizmetTable).toHaveLength(1);
  });
});
