import type { AgendaFirm, Visit } from "../agenda.types";
import { addVisit, editVisit, sendToWaiting, tomorrowOf } from "../agendaActions";
import { dayVisits, formFirmFinder, lastVisits, leftovers, monthAction, planMonth, siklikOf, visitForForm, waitingList } from "../agendaRules";

const firm = (over: Partial<AgendaFirm> = {}): AgendaFirm => ({
  id: "vkn:1", ad: "Firma A", telefon: "", adres: "", siklik: "aylik", bekliyor: null, sonGidis: null, ...over,
});
const visit = (tarih: string, over: Partial<Visit> = {}): Visit => ({
  id: tarih, firmId: "vkn:1", ad: "Firma A", tarih, saat: "", durum: "planlandi", taslak: false, not: "",
  createdAt: "2026-12-01T08:00:00Z", updatedAt: "2026-12-01T08:00:00Z", ...over,
});
const form = (over: object = {}) =>
  ({ buyerVknTckn: "", musteriAdi: "Firma A", tarih: "2026-12-10", bitisTarihi: "", status: "signed", ...over }) as any;
const offDays = [6];

describe("ayı hazırla", () => {
  const plan = (f: AgendaFirm, visits: Visit[] = []) =>
    planMonth({ today: "2026-12-28", month: "2027-01", firms: [f], visits, offDays }).map((p) => p.tarih);

  it("geçen ay gidilen aylık firma aynı güne; pazar pazartesiye kayar", () => {
    expect(plan(firm({ sonGidis: "2026-12-12" }))).toEqual(["2027-01-12"]);
    expect(plan(firm({ sonGidis: "2026-12-17" }))).toEqual(["2027-01-18"]);
  });
  it("aylık olmayan, daha önce gidilmiş ya da hiç gidilmemiş firma yazılmaz", () => {
    expect(plan(firm({ sonGidis: "2026-12-12", siklik: null }))).toEqual([]);
    expect(plan(firm({ sonGidis: "2026-11-12" }))).toEqual([]);
    expect(plan(firm())).toEqual([]);
  });
  it("elle bekletilen yazılmaz; ayı hazırlayıp geri almak engel sayılmaz", () => {
    const f = firm({ sonGidis: "2026-12-12" });
    const again = (deleted: Visit[]) => planMonth({ today: "2026-12-28", month: "2027-01", firms: [f], visits: [], deleted, offDays }).length;
    expect(plan({ ...f, bekliyor: "x" })).toEqual([]);
    expect(again([visit("2027-01-12", { silindi: "x" })])).toBe(0);
    expect(again([visit("2027-01-12", { silindi: "x", geriAlindi: true })])).toBe(1);
    expect(again([visit("2026-12-12", { silindi: "x" })])).toBe(1);
  });
  it("o ayda kaydı olan yazılmaz", () => {
    const f = firm({ sonGidis: "2026-12-12" });
    expect(plan(f, [visit("2027-01-20")])).toEqual([]);
  });
  it("2 ve 3 ayda bir gidilen yalnız sırasının geldiği aya yazılır", () => {
    expect(plan(firm({ siklik: "2ay", sonGidis: "2026-11-12" }))).toEqual(["2027-01-12"]);
    expect(plan(firm({ siklik: "2ay", sonGidis: "2026-12-12" }))).toEqual([]);
    expect(plan(firm({ siklik: "3ay", sonGidis: "2026-10-31" }))).toEqual(["2027-01-30"]); // 31'i pazar
    expect(plan(firm({ siklik: "3ay", sonGidis: "2026-11-12" }))).toEqual([]);
  });
  it("15 günde bir ve haftada bir gidilen ayın bütün günlerine yazılır", () => {
    expect(plan(firm({ siklik: "15gun", sonGidis: "2026-12-22" }))).toEqual(["2027-01-06", "2027-01-21"]);
    expect(plan(firm({ siklik: "haftalik", sonGidis: "2026-12-29" }))).toEqual(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"]);
    expect(plan(firm({ siklik: "15gun", sonGidis: "2026-12-01" }))).toEqual(["2027-01-15", "2027-01-30"]);
    expect(plan(firm({ siklik: "15gun", sonGidis: "2026-11-20" }))).toEqual([]);
  });
  it("ay sonuna yazılmış ziyaretten sonrası sayılır; geçmiş gidilmemiş gün sayılmaz", () => {
    const f = firm({ siklik: "15gun", sonGidis: "2026-12-15" });
    expect(plan(f, [visit("2026-12-30")])).toEqual(["2027-01-14", "2027-01-29"]);
    expect(plan(f, [visit("2026-12-20")])).toEqual(["2027-01-14", "2027-01-29"]);
  });
  it("sık gidilende yeniden hazırlamak yazılanı ve silineni tekrar yazmaz", () => {
    const f = firm({ siklik: "15gun", sonGidis: "2026-12-22" });
    const rows = [visit("2027-01-06"), visit("2027-01-21")];
    expect(plan(f, rows)).toEqual([]);
    const deleted = [{ ...rows[1], silindi: "x" }];
    expect(planMonth({ today: "2026-12-28", month: "2027-01", firms: [f], visits: [rows[0]], deleted, offDays })).toEqual([]);
  });
});

it("sıklık: seçilmemişse aylık; eski kayıttaki her ay bilgisi korunur", () => {
  const prefs = { id: "a", bekliyor: null, updatedAt: "t" };
  expect(siklikOf(undefined)).toBe("aylik");
  expect(siklikOf({ ...prefs, aylik: true })).toBe("aylik");
  expect(siklikOf({ ...prefs, aylik: false })).toBeNull();
  expect(siklikOf({ ...prefs, aylik: false, siklik: "2ay" })).toBe("2ay");
  expect(siklikOf({ ...prefs, siklik: null })).toBeNull();
});

describe("son gidiş", () => {
  const firms = [{ id: "vkn:1", sonFatura: "2026-12-15" }];
  const last = (visits: Visit[], forms: any[] = []) =>
    lastVisits({ firms, visits, forms, firmOfForm: () => "vkn:1" }).get("vkn:1");

  it("ajandada ziyaret yoksa form ile faturanın yenisi", () => {
    expect(last([])).toBe("2026-12-15");
    expect(last([], [form({ tarih: "2026-12-20" })])).toBe("2026-12-20");
    expect(last([], [form({ tarih: "2026-11-01" })])).toBe("2026-12-15");
  });
  it("yapılmış ziyaret varsa sonradan kesilen fatura gidiş sayılmaz", () => {
    expect(last([visit("2026-12-05", { durum: "yapildi" })])).toBe("2026-12-05");
  });
  it("planlı, silinmiş ziyaret ve taslak form sayılmaz", () => {
    expect(last([visit("2026-12-28"), visit("2026-12-27", { durum: "yapildi", silindi: "x" })], [form({ tarih: "2026-12-29", status: "draft" })])).toBe("2026-12-15");
  });
  it("faturası olmayan elle eklenmiş firmada boş", () => {
    expect(lastVisits({ firms: [{ id: "el:1", sonFatura: "" }], visits: [], forms: [], firmOfForm: () => null }).get("el:1")).toBeNull();
  });
});

describe("bekleyenler", () => {
  const today = "2026-12-21";
  const list = (firms: AgendaFirm[], visits: Visit[] = []) => waitingList({ today, firms, visits }).map((i) => `${i.firm.ad}:${i.reason}`);

  it("geçen ay gidilen, bu ay günü olmayan aylık firma düşer", () => {
    expect(list([firm({ sonGidis: "2026-11-14" })])).toEqual(["Firma A:siklik"]);
    expect(list([firm({ sonGidis: "2026-12-01" })])).toEqual([]);
    expect(list([firm({ sonGidis: "2026-11-14", siklik: null })])).toEqual([]);
    expect(list([firm()])).toEqual([]);
  });
  it("üç aydan eski müşteriler listeyi doldurmaz", () => {
    expect(list([firm({ sonGidis: "2026-09-01" })])).toHaveLength(1);
    expect(list([firm({ sonGidis: "2026-08-31" }), firm({ id: "b", sonGidis: "2022-03-01" })])).toEqual([]);
  });
  it("sık gidilen sırasının geldiği haftada, seyrek gidilen sırasının geldiği ayda düşer", () => {
    // Bugün pazartesi; hafta 27 Aralık'ta biter.
    expect(list([firm({ siklik: "15gun", sonGidis: "2026-12-12" })])).toHaveLength(1);
    expect(list([firm({ siklik: "15gun", sonGidis: "2026-12-13" })])).toEqual([]);
    expect(list([firm({ siklik: "haftalik", sonGidis: "2026-12-18" })])).toHaveLength(1);
    expect(list([firm({ siklik: "2ay", sonGidis: "2026-10-30" })])).toHaveLength(1);
    expect(list([firm({ siklik: "2ay", sonGidis: "2026-11-01" })])).toEqual([]);
    expect(list([firm({ siklik: "3ay", sonGidis: "2026-07-05" })])).toHaveLength(1);
    expect(list([firm({ siklik: "3ay", sonGidis: "2026-06-30" })])).toEqual([]);
  });
  it("günü olan ya da önceki günlerden kalan ziyareti olan düşmez", () => {
    const f = firm({ sonGidis: "2026-11-14" });
    expect(list([f], [visit("2026-12-21")])).toEqual([]);
    expect(list([f], [visit("2026-12-20")])).toEqual([]);
    expect(list([f], [visit("2026-11-01")])).toHaveLength(1);
  });
  it("elle bekletilen hep görünür; hiç gidilmemiş önce, sonra en eski", () => {
    expect(
      list([
        firm({ id: "1", ad: "Çiçek", sonGidis: "2026-11-05" }),
        firm({ id: "2", ad: "Bal", sonGidis: "2026-10-05" }),
        firm({ id: "3", ad: "Yeni", siklik: null, bekliyor: "2026-12-20T08:00:00Z" }),
      ])
    ).toEqual(["Yeni:elle", "Bal:siklik", "Çiçek:siklik"]);
  });
});

it("ay düğmesi: ayın son 7 günü hazırla, taslak varsa onayla", () => {
  const firms = [firm({ sonGidis: "2026-12-12" })];
  const at = (today: string, visits: Visit[] = [], selected = today) => monthAction({ today, selected, firms, visits, offDays });
  expect(at("2026-12-24")).toBeNull();
  expect(at("2026-12-25")).toEqual({ kind: "hazirla", month: "2027-01", count: 1 });
  expect(at("2026-12-25", [visit("2027-01-12", { taslak: true })], "2027-01-05")).toEqual({ kind: "onayla", month: "2027-01", count: 1 });
  expect(at("2026-12-25", [visit("2027-01-12", { taslak: true })])).toBeNull();
});

it("gün sırası: saatliler önde, sonra yazılış sırası", () => {
  const day = "2026-12-23";
  const rows = [
    visit(day, { id: "c", createdAt: "2026-12-02" }), visit(day, { id: "b", createdAt: "2026-12-01" }),
    visit(day, { id: "a", saat: "14:00" }), visit(day, { id: "d", saat: "09:30" }), visit(day, { id: "x", silindi: "x" }),
  ];
  expect(dayVisits(rows, day).map((v) => v.id)).toEqual(["d", "a", "b", "c"]);
});

it("önceki günlerden kalanlar: yapılmamış, son 30 gün", () => {
  const rows = [visit("2026-12-22"), visit("2026-12-20", { durum: "yapildi" }), visit("2026-11-23"), visit("2026-11-22"), visit("2026-12-23")];
  expect(leftovers(rows, "2026-12-23").map((v) => v.tarih)).toEqual(["2026-11-23", "2026-12-22"]);
});

it("yarına: bugünden ya da kaydın gününden sonraki iş günü", () => {
  expect(tomorrowOf(visit("2026-12-20"), "2026-12-23", offDays)).toBe("2026-12-24");
  expect(tomorrowOf(visit("2026-12-26"), "2026-12-23", offDays)).toBe("2026-12-28");
});

it("dokunulan taslak kesinleşir; bekleyene gönderilen kayıt silinir, güne yazılan firma bekleyenden çıkar", () => {
  const draft = visit("2027-01-12", { taslak: true });
  expect(editVisit(draft, { not: "x" }, "t").visits![0]).toMatchObject({ taslak: false, not: "x", updatedAt: "t" });
  expect(sendToWaiting(draft, firm(), "t")).toMatchObject({ visits: [{ silindi: "t" }], prefs: [{ id: "vkn:1", bekliyor: "t" }] });
  expect(addVisit(firm({ bekliyor: "t", siklik: null }), { tarih: "2026-12-24" }, { id: "n", now: "u" }).prefs).toEqual([
    { id: "vkn:1", bekliyor: null, updatedAt: "u" },
  ]);
});

it("formun firması: numara önce; farklı numaralı aynı ad karışmaz", () => {
  const find = formFirmFinder([{ id: "vkn:1234567890", ad: "İLAÇ A.Ş." }, { id: "el:1", ad: "Bakkal" }], [{ firmId: "vkn:1234567890", ad: "Eski Ad" }]);
  expect(find({ buyerVknTckn: "1234567890", musteriAdi: "başka" })).toBe("vkn:1234567890");
  expect(find({ buyerVknTckn: "", musteriAdi: "ilaç a.ş." })).toBe("vkn:1234567890");
  expect(find({ buyerVknTckn: "", musteriAdi: "Eski Ad" })).toBe("vkn:1234567890");
  expect(find({ buyerVknTckn: "9999999999", musteriAdi: "İlaç A.Ş." })).toBeNull();
  expect(find({ buyerVknTckn: "9999999999", musteriAdi: "Bakkal" })).toBe("el:1");
  expect(find({ buyerVknTckn: "", musteriAdi: "" })).toBeNull();
});

it("imzalanan formun ziyareti: kart, yoksa firmanın o günkü planı", () => {
  const rows = [visit("2026-12-10", { id: "a" }), visit("2026-12-11", { id: "b" })];
  expect(visitForForm({ visitId: "b", tarih: "2026-12-10" }, "vkn:1", rows)?.id).toBe("b");
  expect(visitForForm({ tarih: "2026-12-10" }, "vkn:1", rows)?.id).toBe("a");
  expect(visitForForm({ tarih: "2026-12-09", bitisTarihi: "2026-12-11" }, "vkn:1", rows)?.id).toBe("a");
  expect(visitForForm({ tarih: "2026-12-12" }, "vkn:1", rows)).toBeNull();
  expect(visitForForm({ tarih: "2026-12-10" }, null, rows)).toBeNull();
  // Karttaki ziyaret zaten yapıldıysa aynı günkü başka kayda sıçramaz.
  expect(visitForForm({ visitId: "b", tarih: "2026-12-10" }, "vkn:1", [rows[0], { ...rows[1], durum: "yapildi" }])).toBeNull();
});
