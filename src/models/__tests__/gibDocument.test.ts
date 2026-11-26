import {
  CANCEL_REQUESTED_STATUS,
  DELETED_STATUS,
  GibDocument,
  isApprovedStatus,
  isCancelRequestedStatus,
  isCancelledOrDeletedStatus,
  isPendingDraftStatus,
  markCancelRequested,
} from "../gibDocument";

function doc(ettn: string, onayDurumu: string): GibDocument {
  return { ettn, belgeNo: "", alici: "", aliciVknTckn: "", tarih: "", tutar: "", onayDurumu, belgeTuru: "FATURA", raw: {} };
}

describe("gibDocument status helpers", () => {
  it("tells drafts, approved, deleted and cancel-requested documents apart", () => {
    expect(isPendingDraftStatus("Onaylanmadı")).toBe(true);
    expect(isApprovedStatus("Onaylandı")).toBe(true);
    expect(isCancelledOrDeletedStatus(DELETED_STATUS)).toBe(true);
    expect(isCancelRequestedStatus(DELETED_STATUS)).toBe(false);
    expect(isCancelledOrDeletedStatus(CANCEL_REQUESTED_STATUS)).toBe(true);
    expect(isCancelRequestedStatus(CANCEL_REQUESTED_STATUS)).toBe(true);
    expect(isPendingDraftStatus(CANCEL_REQUESTED_STATUS)).toBe(false);
  });

  it("marks only approved invoices that already have a cancellation request", () => {
    const docs = [doc("a", "Onaylandı"), doc("b", "Onaylandı"), doc("c", "Onaylanmadı")];
    const marked = markCancelRequested(docs, new Set(["a", "c"]));
    expect(marked.map((d) => d.onayDurumu)).toEqual([CANCEL_REQUESTED_STATUS, "Onaylandı", "Onaylanmadı"]);
  });

  it("returns the same array when nothing was requested", () => {
    const docs = [doc("a", "Onaylandı")];
    expect(markCancelRequested(docs, new Set())).toBe(docs);
  });
});
