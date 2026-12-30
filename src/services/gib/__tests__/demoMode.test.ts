jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "cache/",
  downloadAsync: jest.fn(),
  getInfoAsync: jest.fn(async () => ({ exists: false })),
  moveAsync: jest.fn(),
}));
// Sahte GİB'in göstermelik gecikmesi testte beklenmez.
jest.mock("../../../utils/async", () => ({ ...jest.requireActual("../../../utils/async"), wait: (ms: number) => new Promise<void>((done) => ms < 1000 && done()) }));
jest.mock("expo-print", () => ({ printToFileAsync: jest.fn(async () => ({ uri: "tmp.pdf" })) }));

import axios from "axios";
import dayjs from "dayjs";
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as SecureStore from "expo-secure-store";

import { isApprovedStatus, isCancelRequestedStatus, isPendingDraftStatus } from "../../../models/gibDocument";
import type { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { startImport } from "../../../modules/firms/firmImporter";
import { buildInvoiceDraftInput } from "../../../screens/invoice-draft/domain/invoiceDraftBuilder";
import { canEditDetail, formFromDetail } from "../../../screens/invoice-draft/domain/draftEdit";
import { DEMO_SMS_CODE, DuplicateInvoiceError, GibService } from "..";

jest.mock("../../../storage/database", () => ({ initDatabase: jest.fn(), getDatabase: jest.fn() }));

const today = dayjs().format("DD/MM/YYYY");
const input = (over: Partial<InvoiceDraftInput> = {}): InvoiceDraftInput => ({
  vknTckn: "0000000999",
  aliciUnvan: "Deneme <b>Müşteri</b>",
  aliciAdi: "",
  aliciSoyadi: "",
  vergiDairesi: "Örnek",
  adres: "Yol 1",
  mahalleSemtIlce: "Merkez",
  sehir: "Örnek",
  ulke: "Türkiye",
  tarih: today,
  saat: "09:00:00",
  lines: [{ malHizmet: "İlaçlama", miktar: 2, birimFiyat: 100, kdvOrani: 20 }],
  ...over,
});

function demo() {
  const gib = new GibService();
  gib.startDemo();
  return gib;
}
const listAll = async (gib: GibService) =>
  (await gib.getIssuedDocumentsInRange(dayjs().subtract(60, "day").toDate(), new Date())).documents;

// Asıl söz: deneme sırasında ağa ve güvenli alana hiç dokunulmaz.
afterEach(() => {
  expect((axios as any).post).not.toHaveBeenCalled();
  expect(FileSystem.downloadAsync).not.toHaveBeenCalled();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});

it("açılınca taslak, onaylı ve silinmiş örnekler listelenir; bugün hep dolu", async () => {
  const gib = demo();
  expect(gib.isLoggedIn).toBe(true);
  expect(gib.username).toBe("");
  const docs = await listAll(gib);
  expect(docs).toHaveLength(8);
  expect(docs.filter((d) => isApprovedStatus(d.onayDurumu))).toHaveLength(5);
  expect(new Set(docs.map((d) => d.ettn)).size).toBe(8);
  expect(await gib.getIssuedDocuments(today, today)).toHaveLength(2);
});

it("taslak oluşur, düzenlenir, onaylanır ve iptali istenir", async () => {
  const gib = demo();
  const created = (await gib.createInvoiceDraft(input())).document!;
  expect(created).toMatchObject({ aliciVknTckn: "0000000999", tutar: "240.00" });
  expect(isPendingDraftStatus(created.onayDurumu)).toBe(true);

  const detail = (await gib.getInvoiceDetails(created.ettn))!;
  expect(canEditDetail(detail)).toBe(true);
  const form = formFromDetail(detail);
  form.lines[0].birimFiyat = "150";
  const updated = await gib.updateInvoiceDraft(buildInvoiceDraftInput(form), detail);
  expect(updated.verified).toBe(true);
  expect(updated.document).toMatchObject({ ettn: created.ettn, belgeNo: created.belgeNo, tutar: "360.00" });
  expect(await gib.getIssuedDocuments(today, today)).toHaveLength(3);

  const { oid } = await gib.sendApprovalSms();
  await expect(gib.approveWithSmsCode("000000", oid, [created])).rejects.toThrow(DEMO_SMS_CODE);
  const approved = await gib.approveWithSmsCode(DEMO_SMS_CODE, oid, [created]);
  expect(approved.outcome).toBe("confirmed");

  const cancelled = await gib.createCancellationRequest(approved.documents[0], "Yanlış tutar");
  expect(cancelled.mode).toBe("cancellation_requested");
  const after = (await gib.getIssuedDocuments(today, today)).find((d) => d.ettn === created.ettn)!;
  expect(isCancelRequestedStatus(after.onayDurumu)).toBe(true);
});

it("aynı alıcıya ikinci fatura gerçekteki gibi sorulur", async () => {
  const gib = demo();
  await gib.createInvoiceDraft(input());
  await expect(gib.createInvoiceDraft(input())).rejects.toBeInstanceOf(DuplicateInvoiceError);
  expect((await gib.createInvoiceDraft(input(), { allowDuplicate: true })).document).not.toBeNull();
});

it("bütün örnek faturaların ayrıntısı açılır; taslaklar düzenlenebilir ve silinir", async () => {
  const gib = demo();
  for (const doc of await listAll(gib)) {
    expect(canEditDetail((await gib.getInvoiceDetails(doc.ettn))!)).toBe(true);
  }
  const [draft] = await gib.getIssuedDocuments(today, today);
  expect((await gib.deleteDraftInvoice(draft, "Hatalı")).mode).toBe("draft_deleted");
  const after = (await gib.getIssuedDocuments(today, today)).find((d) => d.ettn === draft.ettn)!;
  expect(isPendingDraftStatus(after.onayDurumu)).toBe(false);
});

it("PDF'te ve dosya adında deneme olduğu yazar, yazılanlar HTML olarak çalışmaz", async () => {
  const gib = demo();
  const { document } = await gib.createInvoiceDraft(input());
  const uri = await gib.downloadDocument(document!);
  expect(uri).toMatch(/^cache\/DENEME_.*\.pdf$/);
  const html = (Print.printToFileAsync as jest.Mock).mock.calls.at(-1)[0].html;
  expect(html).toContain("Fatura değildir");
  expect(html).toContain("GEÇERSİZDİR");
  expect(html).toContain("&lt;b&gt;Müşteri");
  expect(html).not.toContain("<b>Müşteri");
  expect(html).not.toMatch(/GİB|Gelir İdaresi/);
});

it("örnek firmalar gerçek kayıtlara aktarılamaz", async () => {
  await expect(startImport(demo())).rejects.toThrow("Deneme modunda");
});

it("çıkınca oturum kapanır, sonraki deneme baştan başlar", async () => {
  const gib = demo();
  const { document } = await gib.createInvoiceDraft(input());
  await gib.logout();
  expect(gib.isDemo).toBe(false);
  expect(gib.isLoggedIn).toBe(false);
  await expect(gib.getIssuedDocuments(today, today)).rejects.toThrow("Oturum");

  gib.startDemo();
  expect((await listAll(gib)).some((d) => d.ettn === document!.ettn)).toBe(false);
  expect(await listAll(gib)).toHaveLength(8);
});
