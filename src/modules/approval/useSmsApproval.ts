import { useEffect, useRef, useState } from "react";

import { GibDocument } from "../../models/gibDocument";
import {
  ApprovalOutcome,
  GibService,
  GibSessionExpiredError,
} from "../../services/gib";

export type SmsApprovalStep = "confirm" | "code" | "done";

/** Yeni kod istemeden önce beklenecek süre. */
const RESEND_COOLDOWN_SECONDS = 60;

type Params = {
  gib: GibService;
  documents: GibDocument[];
  onApproved: (updated: GibDocument[]) => void;
};

export function useSmsApproval({ gib, documents, onApproved }: Params) {
  const [step, setStep] = useState<SmsApprovalStep>("confirm");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [oid, setOid] = useState<string | null>(null);
  const [maskedPhone, setMaskedPhone] = useState("");
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [outcome, setOutcome] = useState<ApprovalOutcome | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => stopTimer, []);

  function startCooldown() {
    stopTimer();
    setResendIn(RESEND_COOLDOWN_SECONDS);

    timerRef.current = setInterval(() => {
      setResendIn((current) => {
        if (current <= 1) {
          stopTimer();
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  }

  function reset() {
    stopTimer();
    setStep("confirm");
    setBusy(false);
    setError("");
    setOid(null);
    setMaskedPhone("");
    setCode("");
    setResendIn(0);
    setOutcome(null);
  }

  async function sendCode() {
    if (busy) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const request = await gib.sendApprovalSms();

      setOid(request.oid);
      setMaskedPhone(request.maskedPhone);
      setCode("");
      setStep("code");
      startCooldown();
    } catch (err: any) {
      setError(err?.message ?? "SMS kodu gönderilemedi.");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (busy || !oid) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const result = await gib.approveWithSmsCode(code, oid, documents);

      stopTimer();
      setOutcome(result.outcome);
      setStep("done");
      onApproved(result.documents);
    } catch (err: any) {
      if (err instanceof GibSessionExpiredError) {
        // Oturum yenilendi ama eski kod/oid geçersiz; kullanıcı yeni kod istemeli.
        stopTimer();
        setOid(null);
        setCode("");
        setResendIn(0);
        setStep("confirm");
        setError("Oturum yenilendi. Lütfen yeni bir SMS kodu isteyin.");
      } else {
        setError(err?.message ?? "Onay başarısız oldu.");
      }
    } finally {
      setBusy(false);
    }
  }

  return {
    step,
    busy,
    error,
    maskedPhone,
    code,
    setCode,
    resendIn,
    outcome,
    canApprove: Boolean(oid) && code.replace(/\s+/g, "").length >= 4 && !busy,
    sendCode,
    approve,
    reset,
  };
}
