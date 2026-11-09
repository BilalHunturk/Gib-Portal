import { DraftLineForm, InvoiceDraftFormSnapshot } from "../../types";
import { buildInvoiceDraftInput } from "../invoiceDraftBuilder";
import {
  calculateDraftTotals,
  calculateLineTotal,
  toNumber,
} from "../invoiceDraftCalculations";
import { validateInvoiceDraftForm } from "../invoiceDraftValidation";

function line(overrides: Partial<DraftLineForm> = {}): DraftLineForm {
  return {
    id: "1",
    malHizmet: "Hizmet Bedeli",
    miktar: "1",
    birimFiyat: "100",
    kdvOrani: "20",
    birim: "C62",
    vergiCesidi: " ",
    iskontoArttm: "İskonto",
    iskontoOrani: "0",
    ...overrides,
  };
}

function snapshot(
  overrides: Partial<InvoiceDraftFormSnapshot> = {}
): InvoiceDraftFormSnapshot {
  return {
    buyerType: "person",
    vknTckn: "12345678901",
    aliciUnvan: "",
    aliciAdi: "Ayşe",
    aliciSoyadi: "Yılmaz",
    vergiDairesi: "Konak",
    adres: "Atatürk Cad. No:1",
    mahalleSemtIlce: "Alsancak",
    sehir: "İzmir",
    ulke: "Türkiye",
    binaAdi: "",
    binaNo: "",
    kapiNo: "",
    kasabaKoy: "",
    postaKodu: "",
    faturaTipi: "SATIS",
    paraBirimi: "TRY",
    dovzTLkur: "0",
    siparisNumarasi: "",
    siparisTarihi: "",
    irsaliyeNumarasi: "",
    irsaliyeTarihi: "",
    tel: "",
    eposta: "",
    websitesi: "",
    note: "",
    lines: [line()],
    ...overrides,
  };
}

describe("toNumber", () => {
  it.each([
    ["12", 12],
    ["12,5", 12.5],
    ["12.5", 12.5],
    [" 7 ", 7],
    ["", 0],
    ["abc", 0],
  ])("%p -> %p", (input, expected) => {
    expect(toNumber(input)).toBe(expected);
  });
});

describe("calculateLineTotal / calculateDraftTotals", () => {
  it("satır genel toplamı matrah + KDV olur", () => {
    const total = calculateLineTotal(line({ miktar: "2", iskontoOrani: "10" }));

    expect(total.araToplam).toBe(200);
    expect(total.iskontoTutari).toBe(20);
    expect(total.matrah).toBe(180);
    expect(total.kdvTutari).toBe(36);
    expect(total.genelToplam).toBe(216);
  });

  it("iskonto ve artırımı ayrı toplar", () => {
    const totals = calculateDraftTotals([
      line({ iskontoOrani: "10" }),
      line({ id: "2", iskontoArttm: "Artırım", iskontoOrani: "5" }),
    ]);

    expect(totals.araToplam).toBe(200);
    expect(totals.toplamIskonto).toBe(10);
    expect(totals.toplamArtirim).toBe(5);
    expect(totals.matrah).toBe(195);
    expect(totals.kdvTutari).toBe(39);
    expect(totals.genelToplam).toBe(234);
  });
});

describe("validateInvoiceDraftForm", () => {
  it("geçerli formda boş döner", () => {
    expect(validateInvoiceDraftForm(snapshot())).toBe("");
  });

  it("şahıs için 11 haneli TCKN ister", () => {
    expect(
      validateInvoiceDraftForm(snapshot({ vknTckn: "1234567890" }))
    ).toMatch(/TCKN 11 haneli/);
  });

  it("kurumsal için unvan ister", () => {
    expect(
      validateInvoiceDraftForm(
        snapshot({ buyerType: "corporate", vknTckn: "1234567890" })
      )
    ).toMatch(/unvan/);
  });

  it("sıfır fiyatlı kalemi reddeder", () => {
    expect(
      validateInvoiceDraftForm(snapshot({ lines: [line({ birimFiyat: "0" })] }))
    ).toMatch(/1\. kalemde birim fiyat/);
  });

  it("yüzde 100 üzeri iskontoyu reddeder", () => {
    expect(
      validateInvoiceDraftForm(
        snapshot({ lines: [line({ iskontoOrani: "150" })] })
      )
    ).toMatch(/%100/);
  });
});

describe("buildInvoiceDraftInput", () => {
  it("alıcı tipine göre alanları temizler ve kırpar", () => {
    const input = buildInvoiceDraftInput(
      snapshot({ aliciUnvan: "Kalan Unvan", aliciAdi: "  Ayşe " })
    );

    expect(input.aliciUnvan).toBe("");
    expect(input.aliciAdi).toBe("Ayşe");
    expect(input.lines[0]).toMatchObject({
      miktar: 1,
      birimFiyat: 100,
      kdvOrani: 20,
      iskontoOrani: 0,
    });
    expect(input.tarih).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });
});
