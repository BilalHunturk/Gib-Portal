import { CANCEL_REQUESTED_STATUS, DELETED_STATUS, GibDocument } from "../../../models/gibDocument";
import { syncFormInvoices } from "../invoiceLink";
import * as db from "../treatmentDb";

jest.mock("../treatmentDb", () => ({
  initTreatmentTables: jest.fn(),
  listForms: jest.fn(),
  getForm: jest.fn(),
  saveForm: jest.fn(),
}));

const listed = [
  { id: "a", status: "signed", invoiceEttn: "E-1", invoiceBelgeNo: "B1" },
  { id: "b", status: "signed", invoiceEttn: "E-2", invoiceBelgeNo: "B2" },
  { id: "c", status: "signed" },
];
const doc = (ettn: string, onayDurumu: string) => ({ ettn, onayDurumu }) as GibDocument;
const saved = () => (db.saveForm as jest.Mock).mock.calls.map(([form]) => form);

beforeEach(() => {
  jest.clearAllMocks();
  (db.listForms as jest.Mock).mockResolvedValue(listed);
  // Formun tamamı imzayla gelir; imzasız liste kaydı geri yazılmamalı.
  (db.getForm as jest.Mock).mockImplementation(async (id) => ({ ...listed.find((f) => f.id === id), musteriImzaPng: "IMZA" }));
});

it("silinen taslağın bağı kalkar, imza korunur, diğer formlara dokunulmaz", async () => {
  await syncFormInvoices([doc("E-1", DELETED_STATUS), doc("E-2", "Onaylandı")]);
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ id: "a", musteriImzaPng: "IMZA" });
  expect(saved()[0].invoiceEttn).toBeUndefined();
});

it("iptal talebinde bağ kalır ve işaretlenir", async () => {
  await syncFormInvoices([doc("E-2", CANCEL_REQUESTED_STATUS)]);
  expect(saved()).toEqual([expect.objectContaining({ id: "b", invoiceEttn: "E-2", invoiceCancelling: true })]);
});

it("arada başka fatura bağlandıysa ona dokunmaz", async () => {
  (db.getForm as jest.Mock).mockResolvedValue({ ...listed[0], invoiceEttn: "E-9" });
  await syncFormInvoices([doc("E-1", DELETED_STATUS)]);
  expect(saved()).toEqual([]);
});

it("reddedilen iptal talebi faturayı değiştirmez", async () => {
  await syncFormInvoices([doc("E-1", "İptal Talebi Reddedildi")]);
  expect(saved()).toEqual([]);
});

it("silinen veya iptal edilen belge yoksa formları hiç okumaz", async () => {
  await syncFormInvoices([doc("E-1", "Onaylandı"), doc("E-2", "Onaylanmadı")]);
  expect(db.listForms).not.toHaveBeenCalled();
});
