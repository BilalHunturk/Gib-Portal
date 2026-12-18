import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { hasSmsReadPermission, SmsConsent } from "../../../modules/sms-consent";
import { extractSmsCode, isGibApprovalSms } from "./smsCode";

/** SMS, gönderim yanıtından biraz önce gelebilir; gelen kutusu bu payla taranır. */
const INBOX_LOOKBACK_MS = 30 * 1000;

/**
 * Kod ekranı açıkken GİB onay SMS'ini yakalayıp kodu kutuya yazar.
 * Onay yine kullanıcının "Onayla" dokunuşuyla gider.
 *
 * - SMS izni verilmişse: SMS sormadan okunur. Ayrıca gelen kutusu taranır;
 *   kullanıcı uygulamadan çıkıp döndüğünde gelmiş olan kod da bulunur.
 * - İzin yoksa: Android SMS User Consent her mesaj için "okusun mu?" diye sorar.
 *
 * GİB dışı mesajlar yok sayılır. Modül yoksa (iOS / eski derleme) hiçbir şey
 * yapmaz; Yapıştır her durumda çalışır.
 */
export function useSmsAutoFill(
  active: boolean,
  sentAt: number | null,
  onCode: (code: string) => void
) {
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  /** SMS izni var ve sormadan okunuyor mu (ekranda yönlendirme göstermek için). */
  const [direct, setDirect] = useState(false);
  const recheckRef = useRef<() => void>(() => {});

  useEffect(() => {
    const native = SmsConsent;
    if (!active || !native) {
      return;
    }

    let stopped = false;
    let direct = false;

    const take = (message: string) => {
      const code = isGibApprovalSms(message) ? extractSmsCode(message) : null;
      if (code && !stopped) onCodeRef.current(code);
      return code != null;
    };

    const listenConsent = () => {
      if (stopped || direct) return;
      // Gönderen harfli ad ("GIB") olduğu için numara süzgeci verilmez.
      native.start(null).catch((err) => console.warn("SMS dinleme başlatılamadı", err));
    };

    const scanInbox = async () => {
      if (!direct || sentAt == null) return;
      try {
        const bodies = await native.readRecent(sentAt - INBOX_LOOKBACK_MS);
        // En yeni GİB mesajı geçerli koddur.
        bodies.some(take);
      } catch (err) {
        console.warn("Gelen kutusu okunamadı", err);
      }
    };

    const smsSub = native.addListener("onSms", ({ message }) => {
      if (stopped) return;
      if (!take(message)) listenConsent();
    });
    const statusSub = native.addListener("onStatus", ({ status }) => {
      // 5 dk dolduysa ya da kullanıcı bir mesajda "Reddet" dediyse ekran
      // hâlâ açıkken sonraki SMS (ör. "Yeni kod iste") için beklemeye devam edilir.
      if (status === "timeout" || status === "denied") listenConsent();
    });
    // İzin sonradan verilirse (ör. Ayarlar'dan dönünce) sormadan okumaya geçilir.
    const upgrade = async () => {
      if (stopped) return;
      if (!direct && (await hasSmsReadPermission()) && !stopped) {
        native.stop(); // bekleyen "okusun mu?" dinlemesi kapanır
        direct = native.startReceiver();
        setDirect(direct);
        if (!direct) listenConsent();
      }
      scanInbox();
    };
    recheckRef.current = upgrade;

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") upgrade();
    });

    hasSmsReadPermission().then((granted) => {
      if (stopped) return;
      direct = granted && native.startReceiver();
      setDirect(direct);
      if (direct) {
        scanInbox();
      } else {
        listenConsent();
      }
    });

    return () => {
      stopped = true;
      recheckRef.current = () => {};
      smsSub.remove();
      statusSub.remove();
      appStateSub.remove();
      native.stop();
    };
  }, [active, sentAt]);

  return { direct, recheck: () => recheckRef.current() };
}
