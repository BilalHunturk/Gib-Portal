import { parseGibDocument } from "../../../models/gibDocument";
import type { Firm, FirmAddress } from "../firm.types";
import { firmIdOf, isRecent, matchesFirm, refreshWeeks, scanWeeks, toFirmInvoice } from "../firmRules";

const doc = (over: Record<string, string> = {}) =>
  parseGibDocument({
    ettn: "e0", belgeNumarasi: "GIB1", aliciVknTckn: "1234567890", aliciUnvanAdSoyad: "ABC Gıda",
    belgeTarihi: "18-10-2026", toplamTutar: "1800", onayDurumu: "Onaylandı", ...over,
  });

describe("firmIdOf", () => {
  it("numarası olan firma numarasıyla tanınır", () => {
    expect(firmIdOf("1234567890", "A")).toBe("vkn:1234567890");
    expect(firmIdOf("1234567890", "B")).toBe("vkn:1234567890");
  });
  it("kimliksiz alıcılar ada göre ayrılır, yazım farkı birleşir", () => {
    expect(firmIdOf("11111111111", "ŞEN İNŞAAT ")).toBe(firmIdOf("", "Şen  inşaat"));
    expect(firmIdOf("11111111111", "Ali")).not.toBe(firmIdOf("11111111111", "Veli"));
  });
});

describe("toFirmInvoice", () => {
  const none = new Set<string>();
  it("yalnız onaylı ve iptal talebi olmayan fatura sayılır", () => {
    expect(toFirmInvoice(doc(), "2026-10-12", none)!.sayilir).toBe(true);
    expect(toFirmInvoice(doc({ onayDurumu: "Onaylanmadı" }), "2026-10-12", none)!.sayilir).toBe(false);
    expect(toFirmInvoice(doc({ onayDurumu: "Silinmiş" }), "2026-10-12", none)!.sayilir).toBe(false);
    expect(toFirmInvoice(doc({ ettn: "e1" }), "2026-10-12", new Set(["e1"]))!.sayilir).toBe(false);
  });
  it("günü aydan karıştırmaz; okunamayan tarihte hafta başını kullanır", () => {
    expect(toFirmInvoice(doc({ belgeTarihi: "05-03-2025" }), "2025-03-03", none)!.tarih).toBe("2025-03-05");
    expect(toFirmInvoice(doc({ belgeTarihi: "bozuk" }), "2026-12-14", none)!.tarih).toBe("2026-12-14");
  });
  it("ETTN'si olmayan belge alınmaz", () => {
    expect(toFirmInvoice(doc({ ettn: "" }), "2026-12-14", none)).toBeNull();
  });
});

it("son 365 gün dahil yeni sayılır", () => {
  expect(isRecent({ sonFatura: "2025-12-20" }, "2026-12-20")).toBe(true);
  expect(isRecent({ sonFatura: "2025-12-19" }, "2026-12-20")).toBe(false);
});

it("arama Türkçe harf, numara ve telefon yazımına takılmaz", () => {
  const record = {
    firm: { ad: "ABC Gıda", vknTckn: "1234567890", telefon: "+90 532 111 22 33" } as Firm,
    addresses: [{ adres: "Lise Cad.", ilce: "İlkadım", sehir: "Samsun" } as FirmAddress],
  };
  for (const q of ["ilkadim", "İLKADIM", "gida abc", "12345", "0532 111", "", "  "]) {
    expect([q, matchesFirm(record, q)]).toEqual([q, true]);
  }
  expect(matchesFirm(record, "atakum")).toBe(false);
  expect(matchesFirm(record, "0")).toBe(true);
});

describe("haftalar", () => {
  const weeks = scanWeeks("2026-12-20", 5);
  it("bugünden 5 yıl geriye boşluksuz gider", () => {
    expect(weeks[0].end).toBe("2026-12-20");
    expect(weeks[weeks.length - 1].start <= "2021-12-20").toBe(true);
    for (let i = 1; i < weeks.length; i++) {
      const gap = (Date.parse(weeks[i - 1].start) - Date.parse(weeks[i].end)) / 86400000;
      expect(gap).toBe(1);
      expect((Date.parse(weeks[i].end) - Date.parse(weeks[i].start)) / 86400000).toBe(6);
    }
  });
  it("başka gün sürdürülünce aynı haftalar tanınır", () => {
    const later = new Set(scanWeeks("2026-12-24", 5).map((w) => w.start));
    expect(weeks.slice(0, 250).every((w) => later.has(w.start))).toBe(true);
  });
  it("yenileme son 35 günü kapsar", () => {
    const recent = refreshWeeks("2026-12-23");
    expect(recent[recent.length - 1].start <= "2026-11-19").toBe(true);
    expect(recent.length).toBeLessThanOrEqual(6);
  });
});
