import { buildTreatmentFormHtml, UZEM_NOTE } from "../formHtml";
import type { FirmProfile, TreatmentForm } from "../treatment.types";

const LOGO = "data:image/png;base64,LOGO";
const STAMP = "data:image/png;base64,STAMP";
const LEAD_SIG = "data:image/png;base64,LEAD";
const CUSTOMER_SIG = "data:image/png;base64,CUST";

function profile(extra: Partial<FirmProfile> = {}): FirmProfile {
  return {
    firmaAdi: "ÖRNEK İLAÇLAMA ve DEZENFEKSİYON HİZMETLERİ",
    adres: "Deneme Mh. Örnek Cd. No: 1 Merkez/ANKARA",
    mesulMudur: "Ayşe DENEME",
    uygulayicilar: "Veli ÖRNEK",
    telefon: "0500 000 00 00",
    web: "www.ornekilaclama.example",
    izinTarihi: "03.03.2023",
    izinSayisi: "123",
    ekipSorumlusu: "İsmail Hakkı ÖZTÜRK",
    stampPng: STAMP,
    ekipSorumlusuImzaPng: LEAD_SIG,
    ...extra,
  };
}

function signedForm(extra: Partial<TreatmentForm> = {}): TreatmentForm {
  return {
    id: "f1",
    status: "signed",
    formNo: "2026-0042",
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T11:05:00.000Z",
    signedAt: "2026-11-20T11:05:00.000Z",
    buyerVknTckn: "1234567890",
    musteriAdi: "İLBAR RESTAURANT LTD. ŞTİ.",
    uygulamaAdresi: "Cumhuriyet Mh. 12. Sk. No: 4 Atakum / Samsun",
    uygulayicilar: "Veli ÖRNEK",
    biocides: [
      {
        biocideId: "b1",
        ticariAd: "Deltacide SC",
        ruhsatTarihi: "01.01.2024",
        ruhsatSayisi: "2024/12",
        aktifMadde: "Deltamethrin %2,5",
        antidot: "Semptomatik tedavi",
        ambalajMiktari: "1 lt",
      },
    ],
    uygulamaSekilleri: ["ulv", "jel"],
    hedefZararli: "Hamamböceği",
    tarih: "2026-11-20",
    baslangicSaati: "10:00",
    bitisSaati: "11:00",
    yerTuru: "isyeri",
    alanM2: "150",
    oneriler: "Uygulamadan sonra 2 saat havalandırın.",
    yetkiliAdi: "Mehmet YILMAZ",
    musteriImzaPng: CUSTOMER_SIG,
    firmSnapshot: profile(),
    ...extra,
  };
}

describe("buildTreatmentFormHtml", () => {
  it("prints every Ek-1 label and value", () => {
    const html = buildTreatmentFormHtml(signedForm(), profile());

    for (const text of [
      "BİYOSİDAL ÜRÜN UYGULAMA İŞLEM FORMU",
      "İLAÇLAMAYI YAPANA AİT BİLGİLER",
      "KULLANILAN İLACA AİT BİLGİLER",
      "UYGULAMA YAPILAN YER HAKKINDA BİLGİLER",
      "Uygulamayı Yapan Firma Adı",
      "Mesul Müdür",
      "Müdürlük İzin Tarih ve Sayısı",
      "Ekip Sorumlusu",
      "Biyosidalın Ticari Adı, Ruhsat Tarih ve Sayısı",
      "Biyosidalın Aktif Maddesi",
      "Biyosidalın Antidotu",
      "Biyosidal Ambalajının Miktarı (kg/litre)",
      "Biyosidal Yapılan Yerin Açık Adresi",
      "Biyosidal Yapılan Hedef Zararlı Türü/Adı",
      "Biyosidal Tarihi, Başlangıç ve Bitiş Saati",
      "Biyosidal Yapılan Yerin Alanı",
      "Alınan Güvenlik Önlemleri, Yapılan Öneri ve Uyarılar",
      "Biyosidal Ekip Sorumlusu",
      "Biyosidal Yapılan Yerin Sorumlusu / Yetkilisi - İmza",
      // değerler
      "ÖRNEK İLAÇLAMA ve DEZENFEKSİYON HİZMETLERİ",
      "Ayşe DENEME",
      "Veli ÖRNEK",
      "03.03.2023-123",
      "İsmail Hakkı ÖZTÜRK",
      "Deltacide SC",
      "01.01.2024 - 2024/12",
      "Deltamethrin %2,5",
      "Semptomatik tedavi",
      "1 lt",
      "Cumhuriyet Mh. 12. Sk. No: 4 Atakum / Samsun",
      "Hamamböceği",
      "20.11.2026 · 10:00 – 11:00",
      "İşyeri",
      "150 m²",
      "Uygulamadan sonra 2 saat havalandırın.",
      "Mehmet YILMAZ",
      "2026-0042",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("ticks only the chosen methods", () => {
    const html = buildTreatmentFormHtml(signedForm(), profile());
    expect(html).toContain("☑ ULV");
    expect(html).toContain("☑ JELL");
    expect(html).toContain("☐ PULVİNAZATÖR");
    expect(html).toContain("☐ DİĞER");
  });

  it("prints end date next to start date when bitisTarihi is set", () => {
    const html = buildTreatmentFormHtml(
      signedForm({ tarih: "2026-11-20", bitisTarihi: "2026-11-22" }),
      profile()
    );
    expect(html).toContain("20.11.2026 – 22.11.2026 · 10:00 – 11:00");
  });

  it("prints a single date when the job ends the same day", () => {
    const html = buildTreatmentFormHtml(
      signedForm({ tarih: "2026-11-20", bitisTarihi: "2026-11-20" }),
      profile()
    );
    expect(html).toContain("20.11.2026 · 10:00 – 11:00");
    expect(html).not.toContain("20.11.2026 – 20.11.2026");
  });

  it("shows daire sayısı only for mesken", () => {
    expect(buildTreatmentFormHtml(signedForm(), profile())).not.toContain("Mesken İse Daire Sayısı");
    const mesken = buildTreatmentFormHtml(signedForm({ yerTuru: "mesken", daireSayisi: "12" }), profile());
    expect(mesken).toContain("Mesken İse Daire Sayısı");
    expect(mesken).toContain(">12<");
  });

  it("escapes HTML and keeps Turkish letters", () => {
    const html = buildTreatmentFormHtml(
      signedForm({ musteriAdi: 'ŞAHİN & OĞUL <GIDA> "A.Ş."' }),
      profile()
    );
    expect(html).toContain("ŞAHİN &amp; OĞUL &lt;GIDA&gt; &quot;A.Ş.&quot;");
    expect(html).not.toContain("<GIDA>");
  });

  it("embeds both signatures and the stamp as data URLs", () => {
    const html = buildTreatmentFormHtml(signedForm(), profile());
    expect(html).toContain(`src="${STAMP}"`);
    expect(html).toContain(`src="${LEAD_SIG}"`);
    expect(html).toContain(`src="${CUSTOMER_SIG}"`);

    const noImages = buildTreatmentFormHtml(
      signedForm({ musteriImzaPng: undefined, firmSnapshot: undefined, status: "draft" }),
      profile({ stampPng: undefined, ekipSorumlusuImzaPng: undefined })
    );
    expect(noImages.split("<img").length - 1).toBe(0);
  });

  it("uses the firm snapshot of a signed form", () => {
    const html = buildTreatmentFormHtml(signedForm(), profile({ mesulMudur: "YENİ MÜDÜR" }));
    expect(html).toContain("Ayşe DENEME");
    expect(html).not.toContain("YENİ MÜDÜR");
  });

  it("logo üstte firma adıyla, kaşe yalnız imza kutusunda basılır", () => {
    const html = buildTreatmentFormHtml(signedForm({ firmSnapshot: profile({ logoPng: LOGO }) }), profile());
    expect(html).toContain(`<div class="letterhead"><img class="logo" src="${LOGO}" /><b>ÖRNEK İLAÇLAMA`);
    expect(html.split(`src="${STAMP}"`).length - 1).toBe(1);
  });

  it("logosuz imzalanmış forma sonradan eklenen logo girmez", () => {
    expect(buildTreatmentFormHtml(signedForm(), profile({ logoPng: LOGO }))).not.toContain(LOGO);
  });

  it("contains the UZEM note verbatim", () => {
    expect(UZEM_NOTE).toBe(
      "NOT: ZEHİRLENME DURUMLARINDA GEREKTİĞİNDE ULUSAL ZEHİR DANIŞMA MERKEZİNİN (UZEM) 114 VE ACİL SAĞLIK HİZMETLERİNİN 112 NOLU TELEFONUNU ARAYINIZ."
    );
    expect(buildTreatmentFormHtml(signedForm(), profile())).toContain(UZEM_NOTE);
  });
});

it("logosu olmayan firmanın formunda firma adı ve EK-1 yazar", () => {
  const html = buildTreatmentFormHtml(signedForm({ firmSnapshot: profile({ firmaAdi: "Temiz Ev İlaçlama" }) }), profile());
  expect(html).toContain('<div class="letterhead"><b>Temiz Ev İlaçlama</b><span>EK-1</span></div>');
});
