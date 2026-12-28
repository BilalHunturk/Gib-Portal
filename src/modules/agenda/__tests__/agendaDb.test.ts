import { openTestDb } from "../../../testing/sqliteTestDb";

let mockDb: any;
let mockId = 0;
jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));
jest.mock("expo-crypto", () => ({ randomUUID: () => `id${++mockId}` }));

import type { FirmInvoice } from "../../firms/firm.types";
import { addManualFirm, deleteManualFirm, getFirm, listFirms, saveAddress, saveDetail, saveWeek, updateFirm } from "../../firms/firmDb";
import { draftFromForm } from "../../treatment/formRules";
import { saveForm } from "../../treatment/treatmentDb";
import { addVisit, confirmMonth, editVisit, prefsOf, removeVisit, sendToWaiting, toggleDone } from "../agendaActions";
import { commit, initAgendaTables, loadAgenda, markFormSigned, mergeManualFirms, prepareMonth } from "../agendaDb";
import { visitFormTarget } from "../visitForm";

const ID = "vkn:1234567890";
const inv = (over: Partial<FirmInvoice> = {}): FirmInvoice => ({
  ettn: "a", belgeNo: "a", firmId: ID, ad: "Firma A", vknTckn: "1234567890", tarih: "2026-12-12", tutar: "1", sayilir: true, ...over,
});
const addInvoice = (over: Partial<FirmInvoice> = {}) => saveWeek({ start: "2026-12-07", end: "2026-12-13" }, [inv(over)], true);
const firmA = async () => (await loadAgenda()).firms.find((f) => f.ad === "Firma A")!;
const form = (over: object = {}) =>
  ({ id: "f", status: "signed", buyerVknTckn: "", musteriAdi: "Firma A", tarih: "2026-12-23", updatedAt: "u", createdAt: "u", ...over }) as any;

beforeEach(async () => {
  mockDb = openTestDb();
  await initAgendaTables();
});

it("yazılan kayıt okunur; geri alınca kalkar, işaret geri alınınca eski haline döner", async () => {
  await addInvoice();
  const undoAdd = await commit(addVisit(await firmA(), { tarih: "2026-12-24" }, { id: "v", now: "2026-12-23T08:00:00Z" }));
  const [visit] = (await loadAgenda()).visits;
  const undoDone = await commit(toggleDone(visit, "2026-12-23T09:00:00Z"));
  expect((await loadAgenda()).visits[0].durum).toBe("yapildi");
  await undoDone();
  expect((await loadAgenda()).visits[0]).toMatchObject({ durum: "planlandi", tarih: "2026-12-24" });
  await undoAdd();
  expect((await loadAgenda()).visits).toEqual([]);
});

it("bekleyene gönderme tek seferde geri alınır", async () => {
  await addInvoice();
  await commit(addVisit(await firmA(), { tarih: "2026-12-24" }, { id: "v", now: "2026-12-23T08:00:00Z" }));
  const undo = await commit(sendToWaiting((await loadAgenda()).visits[0], await firmA(), "2026-12-23T09:00:00Z"));
  expect(await loadAgenda()).toMatchObject({ visits: [], firms: [{ bekliyor: "2026-12-23T09:00:00Z" }] });
  await undo();
  expect(await loadAgenda()).toMatchObject({ visits: [{ id: "v" }], firms: [{ bekliyor: null, siklik: "aylik" }] });
});

it("ayı hazırla iki kez basılınca kopya yazmaz; geri alınca hepsi kalkar", async () => {
  await addInvoice();
  await addInvoice({ ettn: "b", firmId: "vkn:2222222222", vknTckn: "2222222222", ad: "Firma B" });
  const [first, second] = await Promise.all([prepareMonth("2027-01"), prepareMonth("2027-01")]);
  expect([first.count, second.count]).toEqual([2, 0]);
  expect([first.firstDay, second.firstDay]).toEqual(["2027-01-12", null]);
  expect((await loadAgenda()).visits.map((v) => [v.tarih, v.taslak])).toEqual([["2027-01-12", true], ["2027-01-12", true]]);
  await first.undo();
  expect((await loadAgenda()).visits).toEqual([]);
  expect((await prepareMonth("2027-01")).count).toBe(2);
});

it("düzenli gidilmeyen firma ay hazırlanırken yazılmaz", async () => {
  await addInvoice();
  await commit({ prefs: [prefsOf(await firmA(), { siklik: null }, "2026-12-23")] });
  expect((await prepareMonth("2027-01")).count).toBe(0);
});

it("imzalanan form ziyareti yapıldı yapar, firmayı bekleyenden çıkarır", async () => {
  await addInvoice();
  const a = await firmA();
  await commit(addVisit(a, { tarih: "2026-12-23" }, { id: "v", now: "2026-12-22T08:00:00Z" }));
  await commit({ prefs: [prefsOf(a, { bekliyor: "x" }, "2026-12-22")] });
  await saveForm(form());
  await markFormSigned(form());
  expect(await loadAgenda()).toMatchObject({ visits: [{ durum: "yapildi" }], firms: [{ bekliyor: null, sonGidis: "2026-12-23" }] });
});

it("başka güne yazılı kartın formu imzalanınca kart gidilen güne geçer", async () => {
  await addInvoice();
  await commit(addVisit(await firmA(), { tarih: "2026-12-26" }, { id: "v", now: "2026-12-22T08:00:00Z" }));
  await markFormSigned(form({ visitId: "v" }));
  expect((await loadAgenda()).visits[0]).toMatchObject({ durum: "yapildi", tarih: "2026-12-23" });
});

it("elle firma: listede görünür, aynı ad ikinci kez açılmaz, silinir", async () => {
  const added = await addManualFirm({ ad: " Bakkal  Örnek ", telefon: "0555", adres: "Cad 1", ilce: "Atakum" }, "1");
  expect(added).toEqual({ id: "el:1", existed: false });
  expect(await addManualFirm({ ad: "BAKKAL ÖRNEK" }, "2")).toEqual({ id: "el:1", existed: true });
  expect((await listFirms()).map((r) => [r.firm.ad, r.firm.telefon, r.addresses[0].ilce])).toEqual([["Bakkal Örnek", "0555", "Atakum"]]);
  await deleteManualFirm("el:1");
  expect(await listFirms()).toEqual([]);
  await addInvoice();
  await deleteManualFirm(ID);
  expect(await listFirms()).toHaveLength(1);
});

it("elle firma sonradan faturadan gelince ziyaret, ayar, adres ve telefon ona geçer", async () => {
  await addManualFirm({ ad: "Firma A", telefon: "0555", adres: "Cad 1" }, "1");
  await saveAddress({ id: "ek", firmId: "el:1", adres: "Depo", ilce: "", sehir: "", kaynak: "elle", ana: false });
  await commit(addVisit(await firmA(), { tarih: "2026-12-24" }, { id: "v", now: "2026-12-23T08:00:00Z" }));
  await commit({ prefs: [prefsOf(await firmA(), { siklik: null }, "2026-12-23")] });
  await addInvoice({ ad: "FİRMA A" });
  const agenda = await loadAgenda();
  expect(agenda.firms).toHaveLength(1);
  expect(agenda.firms[0]).toMatchObject({ id: ID, siklik: null, telefon: "0555" });
  expect(agenda.visits[0].firmId).toBe(ID);
  expect((await getFirm(ID))!.addresses.map((a) => [a.adres, a.ana])).toEqual([["Cad 1", true], ["Depo", false]]);
});

describe("elle firma faturalı firmayla birleşince", () => {
  const buyer = { type: "corporate", tel: "0362", eposta: "", adres: "X", mahalleSemtIlce: "", sehir: "" } as any;
  const planned = async () => {
    await addManualFirm({ ad: "Firma A" }, "1");
    await commit(addVisit(await firmA(), { tarih: "2026-12-24" }, { id: "v", now: "2026-12-23" }));
    return (await loadAgenda()).visits[0];
  };

  it.each([true, false])("elle yazılan telefon ve e-posta kalır (ayrıntı önce: %s)", async (detailFirst) => {
    await addManualFirm({ ad: "Firma A", telefon: "0555" }, "1");
    await updateFirm("el:1", { eposta: "a@b.c" });
    await addInvoice();
    if (detailFirst) await saveDetail(ID, "a", buyer);
    await loadAgenda();
    if (!detailFirst) await saveDetail(ID, "a", buyer);
    expect((await getFirm(ID))!.firm).toMatchObject({ telefon: "0555", eposta: "a@b.c" });
  });

  it("faturalı firmada elle yazılmış telefon ezilmez", async () => {
    await addInvoice();
    await updateFirm(ID, { ad: "Başka", telefon: "0532" });
    await addManualFirm({ ad: "Firma A", telefon: "0555" }, "1");
    await updateFirm(ID, { ad: "Firma A" });
    await loadAgenda();
    expect((await getFirm(ID))!.firm.telefon).toBe("0532");
  });

  it("tek faturası iptal olsa da listede ve ziyareti bağlı kalır", async () => {
    await planned();
    await addInvoice();
    await loadAgenda();
    await addInvoice({ sayilir: false });
    expect(await loadAgenda()).toMatchObject({ firms: [{ id: ID, sonGidis: null }], visits: [{ firmId: ID }] });
  });

  it("aynı anda iki kez birleştirmek hata vermez", async () => {
    await planned();
    await addInvoice();
    await Promise.all([mergeManualFirms(), mergeManualFirms()]);
    expect((await loadAgenda()).firms).toHaveLength(1);
  });

  it("açık kalmış ekrandan kaydedilen telefon ve adres yeni kayda yazılır", async () => {
    await planned();
    await addInvoice();
    await loadAgenda();
    await updateFirm("el:1", { telefon: "0555" });
    await saveAddress({ id: "ek", firmId: "el:1", adres: "Depo", ilce: "", sehir: "", kaynak: "elle", ana: false });
    expect(await getFirm("el:1")).toMatchObject({ firm: { id: ID, telefon: "0555" }, addresses: [{ adres: "Depo" }] });
    await expect(updateFirm("yok", { telefon: "1" })).rejects.toThrow();
  });

  it("geri alma ve eski ekrandan işaretleme silinen firmaya bağlamaz", async () => {
    const visit = await planned();
    await addInvoice();
    const undo = await commit(toggleDone(visit, "2026-12-24"));
    await loadAgenda();
    await undo();
    expect((await loadAgenda()).visits[0]).toMatchObject({ firmId: ID, durum: "planlandi" });
    await commit({ prefs: [prefsOf({ id: "el:1" }, { siklik: null }, "2026-12-24")] });
    expect((await firmA()).siklik).toBeNull();
  });
});

it("ayı yeniden hazırlamak bekletilen ya da taslağı silinen firmayı geri yazmaz", async () => {
  await addInvoice();
  await addInvoice({ ettn: "b", firmId: "vkn:2222222222", vknTckn: "2222222222", ad: "Firma B" });
  await prepareMonth("2027-01");
  const { visits } = await loadAgenda();
  await commit(sendToWaiting(visits.find((v) => v.ad === "Firma A")!, await firmA(), "2026-12-28"));
  await commit(removeVisit(visits.find((v) => v.ad === "Firma B")!, "2026-12-28"));
  expect((await prepareMonth("2027-01")).count).toBe(0);
  expect((await firmA()).bekliyor).toBe("2026-12-28");
});

it("ekran tazelenmeden yapılan ikinci işlem ilkini ezmez", async () => {
  await addInvoice();
  await prepareMonth("2027-01");
  const stale = await loadAgenda();
  await commit(editVisit(stale.visits[0], { tarih: "2027-01-20" }, "2026-12-28"));
  await commit(confirmMonth(stale.visits, "2027-01", "2026-12-28"));
  expect((await loadAgenda()).visits[0]).toMatchObject({ tarih: "2027-01-20", taslak: false });
  await commit({ prefs: [prefsOf(stale.firms[0], { siklik: null }, "2026-12-28")] });
  await commit({ prefs: [prefsOf(stale.firms[0], { bekliyor: "x" }, "2026-12-28")] });
  expect(await firmA()).toMatchObject({ siklik: null, bekliyor: "x" });
});

it("aynı adda iki faturalı firma varsa elle eklenen birleştirilmez", async () => {
  await addManualFirm({ ad: "Firma A" }, "1");
  await addInvoice();
  await addInvoice({ ettn: "b", firmId: "vkn:2222222222", vknTckn: "2222222222" });
  expect((await loadAgenda()).firms).toHaveLength(3);
});

it("karttan açılan form: varsa o form, yoksa müşterisi dolu yeni form", async () => {
  await addInvoice();
  await commit(addVisit(await firmA(), { tarih: "2026-12-23" }, { id: "v", now: "2026-12-22T08:00:00Z" }));
  const visit = (await loadAgenda()).visits[0];
  expect(await visitFormTarget(visit)).toMatchObject({ form: null, customer: { unvan: "Firma A", vknTckn: "1234567890" } });
  expect((await visitFormTarget({ ...visit, firmId: null, ad: "Yazlık" })).customer.unvan).toBe("Yazlık");
  await saveForm(form({ id: "eski", visitId: "v", status: "cancelled" }));
  await saveForm(form({ id: "yeni", visitId: "v", status: "draft" }));
  expect((await visitFormTarget(visit)).form?.id).toBe("yeni");
});

it("kopyalanan form ziyarete bağlı kalmaz, düzeltme kalır", () => {
  const old = form({ visitId: "v" });
  expect(draftFromForm(old, "k", new Date(), "copy").visitId).toBeUndefined();
  expect(draftFromForm(old, "d", new Date(), "correction").visitId).toBe("v");
});
