import {
  assertEditable,
  isReadOnly,
  draftFromForm,
  markReplaced,
  withStartDate,
  lockForm,
  validateForSigning,
} from "../formRules";
import type { FirmProfile, TreatmentForm } from "../treatment.types";

function profile(extra: Partial<FirmProfile> = {}): FirmProfile {
  return {
    firmaAdi: "SAMSUN İLAÇLAMA ve DEZENFEKTE HİZMETLERİ",
    adres: "Saitbey Mh. Bağdat Cd. No: 78/56 İlkadım/SAMSUN",
    mesulMudur: "Ali ALTUNTAŞ",
    uygulayicilar: "Hande Nur ÖZTÜRK",
    telefon: "0541 856 61 53",
    izinTarihi: "03.03.2023",
    izinSayisi: "123",
    ekipSorumlusu: "İsmail Hakkı ÖZTÜRK",
    ...extra,
  };
}

function validForm(extra: Partial<TreatmentForm> = {}): TreatmentForm {
  return {
    id: "f1",
    status: "draft",
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    buyerVknTckn: "1234567890",
    musteriAdi: "İLBAR RESTAURANT LTD. ŞTİ.",
    uygulamaAdresi: "Atakum / Samsun",
    uygulayicilar: "Hande Nur ÖZTÜRK",
    biocides: [
      {
        biocideId: "b1",
        ticariAd: "Deltacide",
        ruhsatTarihi: "01.01.2024",
        ruhsatSayisi: "2024/12",
        aktifMadde: "Deltamethrin",
        antidot: "Semptomatik tedavi",
        ambalajMiktari: "1 lt",
      },
    ],
    uygulamaSekilleri: ["ulv"],
    hedefZararli: "Hamamböceği",
    tarih: "2026-11-20",
    baslangicSaati: "10:00",
    bitisSaati: "11:00",
    yerTuru: "isyeri",
    alanM2: "150",
    oneriler: "2 saat havalandırın.",
    yetkiliAdi: "Mehmet YILMAZ",
    musteriImzaPng: "data:image/png;base64,AAAA",
    ...extra,
  };
}

const now = new Date("2026-11-20T11:05:00.000Z");

describe("validateForSigning", () => {
  it("accepts a complete form", () => {
    expect(validateForSigning(validForm(), profile())).toEqual({});
  });

  it("requires daire sayısı only for mesken", () => {
    expect(validateForSigning(validForm({ yerTuru: "mesken", daireSayisi: "" }), profile())).toHaveProperty(
      "daireSayisi"
    );
    expect(validateForSigning(validForm({ yerTuru: "isyeri", daireSayisi: "" }), profile())).toEqual({});
  });

  it("requires at least one biocide and one method", () => {
    const errors = validateForSigning(validForm({ biocides: [], uygulamaSekilleri: [] }), profile());
    expect(errors).toHaveProperty("biocides");
    expect(errors).toHaveProperty("uygulamaSekilleri");
  });

  it("requires an explanation when DİĞER is ticked", () => {
    expect(
      validateForSigning(validForm({ uygulamaSekilleri: ["diger"], digerSekilAciklama: " " }), profile())
    ).toHaveProperty("digerSekilAciklama");
  });

  it("requires bitiş after başlangıç", () => {
    expect(
      validateForSigning(validForm({ baslangicSaati: "14:00", bitisSaati: "13:30" }), profile())
    ).toHaveProperty("bitisSaati");
  });

  it("validates bitiş tarihi against başlangıç tarihi and allows overnight hours across days", () => {
    expect(
      validateForSigning(validForm({ tarih: "2026-11-20", bitisTarihi: "2026-11-19" }), profile())
    ).toHaveProperty("bitisTarihi");
    expect(
      validateForSigning(
        validForm({
          tarih: "2026-11-20",
          bitisTarihi: "2026-11-21",
          baslangicSaati: "22:00",
          bitisSaati: "02:00",
        }),
        profile()
      )
    ).toEqual({});
  });

  it.each(["2026-99-99", "2026-02-31", "2027-02-29", "0026-11-20", "25.11.202"])("refuses a day that does not exist: %s", (day) => {
    expect(validateForSigning(validForm({ tarih: day }), profile())).toHaveProperty("tarih");
    expect(validateForSigning(validForm({ bitisTarihi: day }), profile())).toHaveProperty("bitisTarihi");
  });

  it("accepts 29 February in a leap year", () => {
    expect(validateForSigning(validForm({ tarih: "2028-02-29", bitisTarihi: "2028-02-29" }), profile())).toEqual({});
  });

  it("requires the core Ek-1 fields", () => {
    const errors = validateForSigning(
      validForm({ musteriAdi: "", uygulamaAdresi: "", hedefZararli: "", alanM2: "", oneriler: "", uygulayicilar: "" }),
      profile()
    );
    expect(Object.keys(errors)).toEqual(
      expect.arrayContaining(["musteri", "uygulamaAdresi", "hedefZararli", "alanM2", "oneriler", "uygulayicilar"])
    );
  });

  it("requires a customer signature", () => {
    const errors = validateForSigning(validForm({ musteriImzaPng: "", yetkiliAdi: " " }), profile());
    expect(errors).toHaveProperty("musteriImza");
    expect(errors).toHaveProperty("yetkiliAdi");
  });

  it("requires a firm profile with izin tarih/sayı and mesul müdür", () => {
    expect(validateForSigning(validForm(), null)).toHaveProperty("firmProfile");
    expect(validateForSigning(validForm(), profile({ izinSayisi: "" }))).toHaveProperty("firmProfile");
    expect(validateForSigning(validForm(), profile({ faks: "", web: "" }))).toEqual({});
  });
});

describe("lockForm", () => {
  it("assigns the next number and snapshots the profile", () => {
    const p = profile();
    const locked = lockForm(validForm({ yetkiliAdi: undefined, musteriImzaPng: undefined }), {
      profile: p,
      existingNumbers: ["2026-0041"],
      yetkiliAdi: "Mehmet YILMAZ",
      musteriImzaPng: "data:image/png;base64,BBBB",
      now,
    });

    expect(locked).toMatchObject({
      status: "signed",
      formNo: "2026-0042",
      signedAt: now.toISOString(),
      updatedAt: now.toISOString(),
      yetkiliAdi: "Mehmet YILMAZ",
      musteriImzaPng: "data:image/png;base64,BBBB",
      firmSnapshot: p,
    });
  });

  it("throws when the form is invalid", () => {
    expect(() =>
      lockForm(validForm(), {
        profile: profile(),
        existingNumbers: [],
        yetkiliAdi: "X",
        musteriImzaPng: "",
        now,
      })
    ).toThrow();
  });
});

describe("assertEditable", () => {
  it("throws for signed and cancelled forms", () => {
    expect(() => assertEditable(validForm({ status: "signed" }))).toThrow("İmzalı form değiştirilemez");
    expect(() => assertEditable(validForm({ status: "cancelled" }))).toThrow();
    expect(() => assertEditable(validForm())).not.toThrow();
  });
});

describe("draftFromForm", () => {
  const old = validForm({
    status: "signed",
    formNo: "2026-0007",
    signedAt: now.toISOString(),
    yetkiliAdi: "Ali Veli",
    musteriImzaPng: "data:image/png;base64,SIG",
    invoiceEttn: "E1",
    invoiceBelgeNo: "B1",
    pdfPath: "/x.pdf",
    firmSnapshot: profile(),
  });

  it("correction keeps signature, times and invoice; drops number and PDF", () => {
    const d = draftFromForm(old, "f2", now, "correction");
    expect(d).toMatchObject({
      id: "f2",
      status: "draft",
      replacesId: "f1",
      musteriAdi: old.musteriAdi,
      yetkiliAdi: "Ali Veli",
      musteriImzaPng: "data:image/png;base64,SIG",
      tarih: old.tarih,
      bitisSaati: old.bitisSaati,
      // Fatura işin kendisine ait: düzeltme formu aynı faturayı taşır, ikinci fatura kesilmez.
      invoiceEttn: "E1",
    });
    expect(d.formNo).toBeUndefined();
    expect(d.pdfPath).toBeUndefined();
    expect(d.signedAt).toBeUndefined();
    expect(d.firmSnapshot).toBeUndefined();
  });

  it("a pending invoice cancellation follows the correction, not the copy", () => {
    const waiting = { ...old, invoiceCancelling: true };
    expect(draftFromForm(waiting, "f2", now, "correction").invoiceCancelling).toBe(true);
    expect(draftFromForm(waiting, "f3", now, "copy").invoiceCancelling).toBeUndefined();
  });

  it("copy is a new job: today's date, no invoice, not a replacement", () => {
    const later = new Date(2026, 11, 21, 9, 5);
    const d = draftFromForm(old, "f3", later, "copy");
    expect(d).toMatchObject({ id: "f3", status: "draft", tarih: "2026-12-21", baslangicSaati: "09:05", bitisSaati: "" });
    expect(d.musteriImzaPng).toBe(old.musteriImzaPng);
    expect(d.biocides).toEqual(old.biocides);
    expect(d.replacesId).toBeUndefined();
    expect(d.invoiceEttn).toBeUndefined();
    expect(d.invoiceBelgeNo).toBeUndefined();
  });
});

describe("markReplaced", () => {
  it("cancels a signed form and links it to the new one", () => {
    const old = validForm({ status: "signed", formNo: "2026-0007" });
    expect(markReplaced(old, "f2", now)).toMatchObject({ status: "cancelled", replacedById: "f2", formNo: "2026-0007" });
  });

  it("leaves drafts and already cancelled forms alone", () => {
    expect(markReplaced(validForm(), "f2", now)).toBeNull();
    expect(markReplaced(validForm({ status: "cancelled" }), "f2", now)).toBeNull();
  });
});

describe("withStartDate", () => {
  it("moves a same-day end date along with the start date", () => {
    const f = validForm({ tarih: "2026-11-26", bitisTarihi: "2026-11-26" });
    expect(withStartDate(f, "2026-11-25")).toEqual({ tarih: "2026-11-25", bitisTarihi: "2026-11-25" });
  });

  it("fills an empty end date and fixes one that falls before the start", () => {
    expect(withStartDate(validForm({ bitisTarihi: "" }), "2026-11-25")).toEqual({ tarih: "2026-11-25", bitisTarihi: "2026-11-25" });
    const f = validForm({ tarih: "2026-11-20", bitisTarihi: "2026-11-21" });
    expect(withStartDate(f, "2026-11-23")).toEqual({ tarih: "2026-11-23", bitisTarihi: "2026-11-23" });
  });

  it("keeps a deliberately later end date", () => {
    const f = validForm({ tarih: "2026-11-20", bitisTarihi: "2026-11-22" });
    expect(withStartDate(f, "2026-11-21")).toEqual({ tarih: "2026-11-21" });
  });

  it("leaves the end date alone while the start is still being typed", () => {
    const f = validForm({ tarih: "2026-11-20", bitisTarihi: "2026-11-20" });
    expect(withStartDate(f, "25.11")).toEqual({ tarih: "25.11" });
    expect(withStartDate(f, "2026-99-99")).toEqual({ tarih: "2026-99-99" });
  });

  it("compares with the last valid start after the field was retyped", () => {
    // Kullanıcı 26.11.2026'yı silip 25.11.2026 yazdı: form.tarih arada yarım kaldı.
    const f = validForm({ tarih: "25.11.202", bitisTarihi: "2026-11-26" });
    expect(withStartDate(f, "2026-11-25", "2026-11-26")).toEqual({ tarih: "2026-11-25", bitisTarihi: "2026-11-25" });
  });
});

describe("isReadOnly", () => {
  it("treats signed and cancelled forms as read-only", () => {
    expect(isReadOnly(validForm())).toBe(false);
    expect(isReadOnly(validForm({ status: "signed" }))).toBe(true);
    expect(isReadOnly(validForm({ status: "cancelled" }))).toBe(true);
  });
});
