import { GibDocument } from "../../../models/gibDocument";
import {
  RESEND_COOLDOWN_MS,
  SESSION_TTL_MS,
  approvalKey,
  clearApprovalSession,
  getApprovalSession,
  resendSecondsLeft,
  saveApprovalSession,
  updateApprovalCode,
} from "../approvalSession";

const doc = (ettn: string) => ({ ettn }) as GibDocument;

describe("approvalSession", () => {
  afterEach(() => clearApprovalSession());

  it("builds the same key regardless of document order", () => {
    expect(approvalKey([doc("b"), doc("a")])).toBe(approvalKey([doc("a"), doc("b")]));
  });

  it("resumes a sent code for the same documents after close/reopen", () => {
    const key = approvalKey([doc("x")]);
    saveApprovalSession(key, "oid-1", "*** 53", 1000);
    updateApprovalCode(key, "aB3x");

    const session = getApprovalSession(key, 2000);
    expect(session?.oid).toBe("oid-1");
    expect(session?.code).toBe("aB3x");
  });

  it("does not leak a session to other documents", () => {
    saveApprovalSession(approvalKey([doc("x")]), "oid-1", "", 1000);
    expect(getApprovalSession(approvalKey([doc("y")]), 1000)).toBeNull();
  });

  it("forgets the session after it expires", () => {
    const key = approvalKey([doc("x")]);
    saveApprovalSession(key, "oid-1", "", 0);
    expect(getApprovalSession(key, SESSION_TTL_MS + 1)).toBeNull();
  });

  it("computes the resend countdown from the send time, not a ticking counter", () => {
    const key = approvalKey([doc("x")]);
    const session = saveApprovalSession(key, "oid-1", "", 0);
    expect(resendSecondsLeft(session, 0)).toBe(RESEND_COOLDOWN_MS / 1000);
    expect(resendSecondsLeft(session, 59_500)).toBe(1);
    // Uygulama arka planda kalıp dönse bile süre gerçek zamana göre düşer.
    expect(resendSecondsLeft(session, RESEND_COOLDOWN_MS + 5000)).toBe(0);
  });
});
