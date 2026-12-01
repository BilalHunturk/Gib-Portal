import type { TreatmentForm } from "../../treatment/treatment.types";
import {
  ROOT_FOLDER,
  SyncRow,
  formBackupState,
  formIdFromDataFileName,
  mergeDeletedNumbers,
  parseFormBackup,
  pdfFolderPath,
  pdfVersion,
  pendingTasks,
  restoreDecision,
  serializeFormBackup,
  syncKey,
} from "../backupPlan";

function form(patch: Partial<TreatmentForm> = {}): TreatmentForm {
  return {
    id: "f1",
    status: "signed",
    formNo: "2026-0045",
    createdAt: "2026-11-20T08:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    signedAt: "2026-11-20T09:00:00.000Z",
    buyerVknTckn: "",
    musteriAdi: "Amisos Hotel",
    uygulamaAdresi: "Samsun",
    uygulayicilar: "",
    biocides: [],
    uygulamaSekilleri: [],
    hedefZararli: "",
    tarih: "2026-11-20",
    baslangicSaati: "09:00",
    bitisSaati: "10:00",
    yerTuru: "isyeri",
    alanM2: "",
    oneriler: "",
    ...patch,
  };
}

function synced(rows: Array<[string, string, string]>): Map<string, SyncRow> {
  return new Map(rows.map(([key, fileId, version]) => [key, { key, fileId, version, syncedAt: "x" }]));
}

describe("pdfFolderPath", () => {
  it("files the PDF under year and Turkish month of the treatment date", () => {
    expect(pdfFolderPath(form())).toEqual([ROOT_FOLDER, "2026", "11-Kasım"]);
    expect(pdfFolderPath(form({ tarih: "2027-02-01" }))).toEqual([ROOT_FOLDER, "2027", "02-Şubat"]);
  });

  it("falls back to the signing date, then to an undated folder", () => {
    expect(pdfFolderPath(form({ tarih: "" }))).toEqual([ROOT_FOLDER, "2026", "11-Kasım"]);
    expect(pdfFolderPath(form({ tarih: "", signedAt: undefined, createdAt: "" }))).toEqual([ROOT_FOLDER, "Tarihsiz"]);
  });
});

describe("pendingTasks", () => {
  it("skips drafts and uploads a new signed form's PDF before its data", () => {
    const tasks = pendingTasks([form(), form({ id: "d", status: "draft", signedAt: undefined })], new Map());
    expect(tasks.map((t) => `${t.kind}:${t.formId}`)).toEqual(["pdf:f1", "data:f1"]);
  });

  it("is empty once both files are uploaded at the current versions", () => {
    const f = form();
    const sync = synced([
      [syncKey.pdf("f1"), "p1", pdfVersion(f)],
      [syncKey.data("f1"), "d1", f.updatedAt],
    ]);
    expect(pendingTasks([f], sync)).toEqual([]);
    expect(formBackupState(f, sync)).toBe("done");
  });

  it("re-uploads only the data when a signed form is later cancelled or linked to an invoice", () => {
    const f = form();
    const sync = synced([
      [syncKey.pdf("f1"), "p1", pdfVersion(f)],
      [syncKey.data("f1"), "d1", f.updatedAt],
    ]);
    const changed = { ...f, status: "cancelled" as const, updatedAt: "2026-11-21T10:00:00.000Z" };
    expect(pendingTasks([changed], sync).map((t) => t.kind)).toEqual(["data"]);
    expect(formBackupState(changed, sync)).toBe("pending");
  });

  it("treats a file whose content upload never finished (empty version) as pending", () => {
    const f = form();
    const sync = synced([[syncKey.pdf("f1"), "p1", ""]]);
    expect(pendingTasks([f], sync).map((t) => t.kind)).toEqual(["pdf", "data"]);
  });
});

describe("form backup file", () => {
  it("round-trips the form without the phone-local PDF path", () => {
    const text = serializeFormBackup(form({ pdfPath: "file:///x.pdf", musteriImzaPng: "data:image/png;base64,AA" }), "p1", new Date("2026-11-26T00:00:00Z"));
    const parsed = parseFormBackup(text)!;
    expect(parsed.pdfFileId).toBe("p1");
    expect(parsed.form.pdfPath).toBeUndefined();
    expect(parsed.form.musteriImzaPng).toBe("data:image/png;base64,AA");
  });

  it("rejects unrelated or broken files", () => {
    expect(parseFormBackup("{}")).toBeNull();
    expect(parseFormBackup("not json")).toBeNull();
    expect(formIdFromDataFileName("form-abc-123.json")).toBe("abc-123");
    expect(formIdFromDataFileName("uygulama-verisi.json")).toBeNull();
  });
});

describe("restoreDecision", () => {
  const none = new Set<string>();

  it("adds forms the phone does not have", () => {
    expect(restoreDecision(null, form(), none)).toBe("insert");
  });

  it("does not bring back a form deleted on this phone", () => {
    expect(restoreDecision(null, form(), new Set(["2026-0045"]))).toBe("skip");
  });

  it("keeps whichever copy is newer", () => {
    expect(restoreDecision({ updatedAt: "2026-11-19T00:00:00.000Z" }, form(), none)).toBe("replace");
    expect(restoreDecision({ updatedAt: "2026-11-22T00:00:00.000Z" }, form(), none)).toBe("skip");
    expect(restoreDecision({ updatedAt: form().updatedAt }, form(), none)).toBe("skip");
  });

  it("merges deleted form numbers from both sides", () => {
    expect(mergeDeletedNumbers(["2026-0001"], ["2026-0002", "2026-0001", 5])).toEqual(["2026-0001", "2026-0002"]);
    expect(mergeDeletedNumbers(["a"], undefined)).toEqual(["a"]);
  });
});
