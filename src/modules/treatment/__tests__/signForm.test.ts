import { signForm, SignDeps } from "../signForm";
import type { FirmProfile, TreatmentForm } from "../treatment.types";

const profile: FirmProfile = {
  firmaAdi: "SAMSUN İLAÇLAMA",
  adres: "İlkadım / Samsun",
  mesulMudur: "Ali ALTUNTAŞ",
  uygulayicilar: "Hande Nur ÖZTÜRK",
  telefon: "0541",
  izinTarihi: "03.03.2023",
  izinSayisi: "123",
  ekipSorumlusu: "İsmail Hakkı ÖZTÜRK",
};

function draft(extra: Partial<TreatmentForm> = {}): TreatmentForm {
  return {
    id: "f1",
    status: "draft",
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    buyerVknTckn: "1234567890",
    musteriAdi: "ABC LTD",
    uygulamaAdresi: "Atakum / Samsun",
    uygulayicilar: "Hande Nur ÖZTÜRK",
    biocides: [
      { biocideId: "b", ticariAd: "X", ruhsatTarihi: "1", ruhsatSayisi: "2", aktifMadde: "Y", antidot: "Z", ambalajMiktari: "1 lt" },
    ],
    uygulamaSekilleri: ["ulv"],
    hedefZararli: "Karınca",
    tarih: "2026-11-20",
    baslangicSaati: "10:00",
    bitisSaati: "11:00",
    yerTuru: "isyeri",
    alanM2: "50",
    oneriler: "Havalandırın.",
    ...extra,
  };
}

function deps(form: TreatmentForm, overrides: Partial<SignDeps> = {}) {
  const calls: string[] = [];
  const saved: TreatmentForm[] = [];
  const d: SignDeps = {
    getForm: jest.fn(async () => form),
    getFirmProfile: jest.fn(async () => profile),
    allFormNumbers: jest.fn(async () => ["2026-0003"]),
    saveForm: jest.fn(async (f: TreatmentForm) => {
      calls.push(`save:${f.status}:${f.pdfPath ?? "-"}`);
      saved.push(f);
    }),
    renderPdf: jest.fn(async () => {
      calls.push("render");
      return "/docs/treatment/x.pdf";
    }),
    now: () => new Date("2026-11-20T11:05:00.000Z"),
    ...overrides,
  };
  return { d, calls, saved };
}

const input = { yetkiliAdi: "Mehmet YILMAZ", musteriImzaPng: "data:image/png;base64,AA" };

describe("signForm", () => {
  it("persists the locked form before rendering the PDF", async () => {
    const { d, calls } = deps(draft());
    const result = await signForm("f1", input, d);

    expect(calls).toEqual(["save:signed:-", "render", "save:signed:/docs/treatment/x.pdf"]);
    expect(result).toMatchObject({ status: "signed", formNo: "2026-0004", pdfPath: "/docs/treatment/x.pdf" });
  });

  it("keeps the signed form when PDF rendering fails", async () => {
    const { d, saved } = deps(draft(), {
      renderPdf: jest.fn(async () => {
        throw new Error("print failed");
      }),
    });

    await expect(signForm("f1", input, d)).rejects.toThrow("print failed");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ status: "signed", formNo: "2026-0004" });
  });

  it("refuses a form that is already signed", async () => {
    const { d } = deps(draft({ status: "signed", formNo: "2026-0001" }));
    await expect(signForm("f1", input, d)).rejects.toThrow();
    expect(d.saveForm).not.toHaveBeenCalled();
  });

  it("cancels the old form only once the correction is saved", async () => {
    const old = draft({ id: "old", status: "signed", formNo: "2026-0003" });
    const correction = draft({ id: "f1", replacesId: "old" });
    const { d, saved } = deps(correction, {
      getForm: jest.fn(async (id: string) => (id === "old" ? old : correction)),
    });

    await signForm("f1", input, d);

    expect(saved.map((f) => `${f.id}:${f.status}`)).toEqual(["f1:signed", "old:cancelled", "f1:signed"]);
    expect(saved[1]).toMatchObject({ replacedById: "f1", formNo: "2026-0003" });
  });

  it("refuses when the firm profile is missing", async () => {
    const { d } = deps(draft(), { getFirmProfile: jest.fn(async () => null) });
    await expect(signForm("f1", input, d)).rejects.toThrow();
    expect(d.saveForm).not.toHaveBeenCalled();
  });
});
