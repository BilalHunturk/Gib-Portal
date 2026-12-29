import { buildInvoicePayload } from "../../../../models/invoiceDraft";
import { canEditDetail, formFromDetail } from "../draftEdit";
import { buildInvoiceDraftInput } from "../invoiceDraftBuilder";

/** GİB test ortamının 2026-12-22'de döndürdüğü biçim (alanlar kısaltıldı). */
const detail: Record<string, any> = {
  faturaUuid: "b6ab", belgeNumarasi: "GIB2026000001314", faturaTarihi: "21/12/2026", saat: "09:15:00",
  faturaTipi: "SATIS", paraBirimi: "TRY", dovzTLkur: 0, komisyonTutari: 0,
  siparisNumarasi: "S-1", siparisTarihi: "21/12/2026", irsaliyeNumarasi: "IRS-1", irsaliyeTarihi: "21/12/2026",
  vknTckn: "11111111111", aliciAdi: "DENEME", aliciSoyadi: "IKI", vergiDairesi: "Gaziler",
  bulvarcaddesokak: "Deneme Cd. 1", binaNo: "5", kapiNo: "2", mahalleSemtIlce: "Ilkadim", sehir: "Samsun",
  ulke: "Türkiye", tel: "0362",
  malHizmetTable: [
    { malHizmet: "Hizmet A", miktar: 3, birim: "C62", birimFiyat: 33.33, iskontoOrani: 10, iskontoArttm: "İskonto",
      iskontoTutari: 10, malHizmetTutari: 89.99, kdvOrani: 20, kdvTutari: 18, fiyat: 99.99, V0021Orani: 0 },
    { malHizmet: "Hizmet B", miktar: 1, birim: "C62", birimFiyat: 50, iskontoArttm: "İskonto",
      malHizmetTutari: 50, kdvOrani: 10, kdvTutari: 5, fiyat: 50 },
  ],
  matrah: 139.99, toplamIskonto: 10, vergilerDahilToplamTutar: 162.99, odenecekTutar: 162.99,
  not: "Yalnız;yüzaltmışikitürklirasıdoksandokuzkuruş\nIBAN: TR33 0006\nHesap Sahibi: DENEME\nBanka: Deneme\nİlk hali\n",
};
const withLine = (patch: object) => ({
  ...detail,
  malHizmetTable: [{ ...detail.malHizmetTable[0], ...patch }, detail.malHizmetTable[1]],
});

it("taslağı forma çevirir; otomatik not satırlarını ayıklar", () => {
  expect(formFromDetail(detail)).toMatchObject({
    buyerType: "person", aliciAdi: "DENEME", binaNo: "5", kapiNo: "2", siparisNumarasi: "S-1",
    irsaliyeNumarasi: "IRS-1", tel: "0362", note: "İlk hali",
    lines: [{ malHizmet: "Hizmet A", birimFiyat: "33,33", iskontoOrani: "10" }, { malHizmet: "Hizmet B", kdvOrani: "10" }],
  });
});

it("değiştirilmeden kaydedilirse aynı tutar çıkar", () => {
  const payload = buildInvoicePayload(buildInvoiceDraftInput(formFromDetail(detail)));
  expect(payload.odenecekTutar).toBe(162.99);
  expect(canEditDetail(detail)).toBe(true);
});

it.each([
  ["ek vergi", withLine({ V0021Orani: 5 })],
  ["özel matrah", withLine({ ozelMatrahTutari: 10 })],
  ["elle yazılmış iskonto", withLine({ iskontoTutari: 12 })],
  ["4 haneli birim fiyat", withLine({ birimFiyat: 33.3333 })],
  ["komisyon", { ...detail, komisyonTutari: 5 }],
  ["tevkifat", { ...detail, faturaTipi: "TEVKIFAT" }],
  ["döviz", { ...detail, paraBirimi: "USD" }],
  ["vergi çeşidi", withLine({ vergiCesidi: "9015" })],
  ["iade satırı", { ...detail, iadeTable: [{ faturaNo: "x" }] }],
  ["farklı toplam", { ...detail, odenecekTutar: 150 }],
  ["belge numarası yok", { ...detail, belgeNumarasi: "" }],
  ["kalem yok", { ...detail, malHizmetTable: [] }],
])("%s varsa düzenlemeye açılmaz", (_ad, d) => {
  expect(canEditDetail(d)).toBe(false);
});
