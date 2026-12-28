jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => null }));

import { EMPTY_WORK, isUntouched, previousFormFinder, repeatWork, workOf } from "../previousForm";
import type { Biocide, TreatmentForm } from "../treatment.types";

const ilac = (id: string, extra: Partial<Biocide> = {}): Biocide => ({
  id, ticariAd: `İlaç ${id}`, ruhsatTarihi: "01.01.2020", ruhsatSayisi: "1", aktifMadde: "a", antidot: "b", ambalajMiktari: "1 lt", ...extra,
});
const used = (id: string, extra = {}) => {
  const { id: biocideId, ...rest } = ilac(id);
  return { ...rest, biocideId, ...extra };
};
const form = (over: Partial<TreatmentForm> = {}): TreatmentForm => ({
  id: "f", status: "signed", createdAt: "", updatedAt: "", buyerVknTckn: "", musteriAdi: "Mavi Otel", uygulamaAdresi: "Sahil Cad. No:5",
  uygulayicilar: "Ali", biocides: [used("1", { ambalajMiktari: "2 lt" })], uygulamaSekilleri: ["jel"], hedefZararli: "Hamam böceği",
  tarih: "2026-11-01", baslangicSaati: "09:00", bitisSaati: "10:00", yerTuru: "isyeri", alanM2: "120", oneriler: "Havalandırın",
  yetkiliAdi: "Ayşe", musteriImzaPng: "imza", signedAt: "2026-11-01T10:00:00Z", ...over,
});
const byVkn = (f: { buyerVknTckn: string }) => (f.buyerVknTckn ? `vkn:${f.buyerVknTckn}` : null);
const who = (over = {}) => ({ buyerVknTckn: "", musteriAdi: "Mavi Otel", uygulamaAdresi: "", ...over });

describe("previousFormFinder", () => {
  it("en yeni imzalı formu verir; taslak ve iptal sayılmaz", () => {
    const find = previousFormFinder(
      [
        form({ id: "eski" }),
        form({ id: "yeni", tarih: "2026-12-01" }),
        form({ id: "taslak", status: "draft", tarih: "2026-12-20" }),
        form({ id: "iptal", status: "cancelled", tarih: "2026-12-21" }),
      ],
      byVkn
    );
    expect(find(who({ musteriAdi: "mavi otel " }))?.id).toBe("yeni");
  });

  it("aynı adlı ama numarası farklı firmanın formu gelmez", () => {
    const find = previousFormFinder([form({ id: "baska", buyerVknTckn: "222" })], byVkn);
    expect(find(who({ buyerVknTckn: "111" }))).toBeNull();
    expect(find(who())).toBeNull();
    expect(find(who({ buyerVknTckn: "222", musteriAdi: "Mavi Otel A.Ş." }))?.id).toBe("baska");
  });

  it("birden çok adreste önce aynı adresin formunu verir", () => {
    const find = previousFormFinder([form({ id: "sahil" }), form({ id: "liman", tarih: "2026-12-01", uygulamaAdresi: "Liman Sk. 3" })], byVkn);
    expect(find(who({ uygulamaAdresi: "Sahil Cad No:5, Atakum" }))?.id).toBe("sahil");
    expect(find(who())?.id).toBe("liman");
  });

  it("müşteri adı boşken ya da ilk ziyarette bir şey gelmez", () => {
    const find = previousFormFinder([form({ musteriAdi: "" }), form()], byVkn);
    expect(find(who({ musteriAdi: " " }))).toBeNull();
    expect(find(who({ musteriAdi: "Yeni Müşteri" }))).toBeNull();
  });
});

describe("repeatWork", () => {
  it("işin bilgilerini taşır; imza, yetkili, tarih ve saat gelmez", () => {
    const work = repeatWork(form(), [ilac("1")], "");
    expect(work).toMatchObject({ uygulamaSekilleri: ["jel"], hedefZararli: "Hamam böceği", alanM2: "120", oneriler: "Havalandırın" });
    for (const key of ["musteriImzaPng", "yetkiliAdi", "tarih", "baslangicSaati", "bitisSaati", "visitId"]) expect(work).not.toHaveProperty(key);
  });

  it("ilacın ruhsatı güncel listeden, miktarı önceki formdan gelir; silinmiş ilaç gelmez", () => {
    const old = form({ biocides: [used("1", { ambalajMiktari: "2 lt" }), used("silindi")] });
    expect(repeatWork(old, [ilac("1", { ruhsatSayisi: "yeni" })], "").biocides).toEqual([
      expect.objectContaining({ biocideId: "1", ruhsatSayisi: "yeni", ambalajMiktari: "2 lt" }),
    ]);
  });

  it("silinip yeniden eklenmiş ilacı adından bulur", () => {
    expect(repeatWork(form(), [ilac("9", { ticariAd: "İLAÇ 1" })], "").biocides[0].biocideId).toBe("9");
  });

  it("başka adreste alan ve daire sayısı boş kalır", () => {
    expect(repeatWork(form({ daireSayisi: "4" }), [ilac("1")], "Liman Sk. 3")).toMatchObject({ alanM2: "", daireSayisi: "", hedefZararli: "Hamam böceği" });
    expect(repeatWork(form(), [ilac("1")], "Sahil Cad. No:55").alanM2).toBe("");
    expect(repeatWork(form(), [ilac("1")], "SAHİL CAD. NO:5 Kat 2").alanM2).toBe("120");
  });
});

describe("isUntouched", () => {
  it("boş ya da kendiliğinden dolmuş hal değiştirilebilir, elle değişen değiştirilemez", () => {
    const blank = { ...form(), ...EMPTY_WORK };
    const filled = workOf(form());
    expect(isUntouched(blank, null)).toBe(true);
    expect(isUntouched(form(), filled)).toBe(true);
    expect(isUntouched(form(), null)).toBe(false);
    expect(isUntouched(form({ alanM2: "121" }), filled)).toBe(false);
  });
});
