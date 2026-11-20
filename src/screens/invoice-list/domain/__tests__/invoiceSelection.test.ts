import { GibDocument } from "../../../../models/gibDocument";
import {
  approvableDocuments,
  selectedDocuments,
  toggleSelection,
} from "../invoiceSelection";

function doc(ettn: string, onayDurumu: string): GibDocument {
  return { ettn, onayDurumu, belgeNo: ettn, alici: "A", tarih: "", tutar: "" } as GibDocument;
}

const draftA = doc("a", "Onaylanmadı");
const draftB = doc("b", "Onaylanmadı");
const approved = doc("c", "Onaylandı");
const noEttn = doc("", "Onaylanmadı");

describe("approvableDocuments", () => {
  it("keeps only unapproved documents that have an ETTN", () => {
    expect(approvableDocuments([draftA, approved, noEttn, draftB])).toEqual([draftA, draftB]);
  });
});

describe("toggleSelection", () => {
  it("adds and removes an id without mutating the input", () => {
    const empty = new Set<string>();
    const one = toggleSelection(empty, "a");
    expect([...one]).toEqual(["a"]);
    expect(empty.size).toBe(0);
    expect(toggleSelection(one, "a").size).toBe(0);
  });
});

describe("selectedDocuments", () => {
  it("returns selected approvable documents in list order", () => {
    const selected = new Set(["b", "a", "c"]);
    expect(selectedDocuments([draftA, approved, draftB], selected)).toEqual([draftA, draftB]);
  });

  it("drops ids that are no longer in the list", () => {
    expect(selectedDocuments([draftA], new Set(["zzz"]))).toEqual([]);
  });
});
