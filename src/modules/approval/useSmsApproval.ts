import { useEffect, useMemo, useRef, useState } from "react";

import { GibDocument } from "../../models/gibDocument";
import {
  ApprovalOutcome,
  GibService,
  GibSessionExpiredError,
} from "../../services/gib";
import {
  approvalKey,
  clearApprovalSession,
  getApprovalSession,
  resendSecondsLeft,
  saveApprovalSession,
  updateApprovalCode,
} from "./approvalSession";

export type SmsApprovalStep = "confirm" | "code" | "done";

type Params = {
  gib: GibService;
  documents: GibDocument[];
  onApproved: (updated: GibDocument[]) => void;
};

/**
 * Süren GİB isteği bileşen dışında tutulur: modal istek sürerken kapatılıp
 * yeniden açılırsa aynı istek beklenir, ikinci kez SMS/onay gönderilmez.
 */
let inFlight: { key: string; promise: Promise<unknown> } | null = null;

/**
 * Modal kapalıyken biten isteğin sonucu; yeniden açılan modal bunu bir kez
 * okuyup gösterir (onaylandı ekranı ya da hata mesajı kaybolmasın).
 */
let settled: { key: string; outcome?: ApprovalOutcome; error?: string } | null = null;

function settle(key: string, result: { outcome?: ApprovalOutcome; error?: string }) {
  settled = { key, ...result };
}

function takeSettled(key: string) {
  if (settled?.key !== key) return null;
  const result = settled;
  settled = null;
  return result;
}

function track<T>(key: string, promise: Promise<T>): Promise<T> {
  const entry = { key, promise };
  inFlight = entry;
  const done = () => {
    if (inFlight === entry) {
      inFlight = null;
    }
  };
  promise.then(done, done);
  return promise;
}

/**
 * Bu hook her modal açılışında yeniden kurulur (modal içeriği yalnızca açıkken
 * mount edilir). Başlangıç durumu daima approvalSession'dan okunur; böylece
 * kapat/aç, arka plana gidip dönme ya da yeniden çizim kodu kaybettirmez.
 */
export function useSmsApproval({ gib, documents, onApproved }: Params) {
  const key = useMemo(() => approvalKey(documents), [documents]);
  const initial = getApprovalSession(key);

  const [step, setStep] = useState<SmsApprovalStep>(initial ? "code" : "confirm");
  const [busy, setBusy] = useState(() => inFlight?.key === key);
  const [error, setError] = useState("");
  const [oid, setOid] = useState<string | null>(initial?.oid ?? null);
  const [maskedPhone, setMaskedPhone] = useState(initial?.maskedPhone ?? "");
  const [code, setCodeState] = useState(initial?.code ?? "");
  const [outcome, setOutcome] = useState<ApprovalOutcome | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const mounted = useRef(true);
  const latest = useRef({ onApproved, documents });
  latest.current = { onApproved, documents };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Modal kapalıyken başlayan istek sürüyorsa bitmesini bekle; bitmişse
  // sonucunu (onaylandı / hata) göster. Durum daima oturumdan okunur.
  useEffect(() => {
    const sync = () => {
      if (!mounted.current) return;
      const session = getApprovalSession(key);
      const result = takeSettled(key);
      setBusy(false);
      if (result?.outcome) {
        setOutcome(result.outcome);
        setStep("done");
        return;
      }
      if (result?.error) {
        setError(result.error);
      }
      if (session) {
        setOid(session.oid);
        setMaskedPhone(session.maskedPhone);
        setStep("code");
      }
    };

    const pending = inFlight?.key === key ? inFlight.promise : null;
    if (pending) {
      pending.then(sync, sync);
    } else if (settled?.key === key) {
      sync();
    }
  }, [key]);

  // Geri sayım, gönderim anından hesaplanır; saniyede bir yeniden çizilir.
  const session = oid ? getApprovalSession(key, now) : null;
  const resendIn = resendSecondsLeft(session, now);
  useEffect(() => {
    if (resendIn <= 0) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendIn > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  function setCode(value: string) {
    setCodeState(value);
    updateApprovalCode(key, value);
  }

  async function sendCode() {
    if (busy) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const request = await track(key, gib.sendApprovalSms());
      saveApprovalSession(key, request.oid, request.maskedPhone);

      if (!mounted.current) {
        settle(key, {});
        return;
      }
      setOid(request.oid);
      setMaskedPhone(request.maskedPhone);
      setCodeState("");
      setNow(Date.now());
      setStep("code");
    } catch (err: any) {
      const message = err?.message ?? "SMS kodu gönderilemedi.";
      if (mounted.current) {
        setError(message);
      } else {
        settle(key, { error: message });
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function approve() {
    if (busy || !oid) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const result = await track(
        key,
        gib.approveWithSmsCode(code, oid, latest.current.documents)
      );

      clearApprovalSession(key);
      // Modal kapatılmış olsa da üst ekran sonucu almalı.
      latest.current.onApproved(result.documents);

      if (!mounted.current) {
        settle(key, { outcome: result.outcome });
        return;
      }
      setOutcome(result.outcome);
      setStep("done");
    } catch (err: any) {
      if (err instanceof GibSessionExpiredError) {
        // Oturum yenilendi ama eski kod/oid geçersiz; kullanıcı yeni kod istemeli.
        clearApprovalSession(key);
        const message = "Oturum yenilendi. Lütfen yeni bir SMS kodu isteyin.";
        if (!mounted.current) {
          settle(key, { error: message });
          return;
        }
        setOid(null);
        setCodeState("");
        setStep("confirm");
        setError(message);
      } else {
        const message = err?.message ?? "Onay başarısız oldu.";
        if (mounted.current) {
          setError(message);
        } else {
          settle(key, { error: message });
        }
      }
    } finally {
      if (mounted.current) setBusy(false);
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
    /** Kodun gönderildiği an (SMS'i gelen kutusunda aramak için). */
    sentAt: session?.sentAt ?? null,
    outcome,
    canApprove: Boolean(oid) && code.replace(/\s+/g, "").length >= 4 && !busy,
    sendCode,
    approve,
  };
}
