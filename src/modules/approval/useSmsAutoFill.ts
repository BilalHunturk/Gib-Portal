import { useEffect, useRef } from "react";

import { SmsConsent } from "../../../modules/sms-consent";
import { extractSmsCode, isGibApprovalSms } from "./smsCode";

/**
 * Kod ekranı açıkken GİB onay SMS'ini yakalayıp kodu kutuya yazar.
 * Onay yine kullanıcının "Onayla" dokunuşuyla gider.
 *
 * Uygulama SMS izni istemez (izin, dosyadan kurulumu engelletebiliyor);
 * Android SMS User Consent her mesaj için "okusun mu?" diye sorar.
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

  useEffect(() => {
    const native = SmsConsent;
    if (!active || !native) {
      return;
    }

    let stopped = false;

    const listen = () => {
      if (stopped) return;
      // Gönderen harfli ad ("GIB") olduğu için numara süzgeci verilmez.
      native.start(null).catch((err) => console.warn("SMS dinleme başlatılamadı", err));
    };

    const smsSub = native.addListener("onSms", ({ message }) => {
      if (stopped) return;
      const code = isGibApprovalSms(message) ? extractSmsCode(message) : null;
      if (code) {
        onCodeRef.current(code);
      } else {
        listen();
      }
    });
    const statusSub = native.addListener("onStatus", ({ status }) => {
      // 5 dk dolduysa ya da kullanıcı bir mesajda "Reddet" dediyse ekran
      // hâlâ açıkken sonraki SMS (ör. "Yeni kod iste") için beklemeye devam edilir.
      if (status === "timeout" || status === "denied") listen();
    });
    listen();

    return () => {
      stopped = true;
      smsSub.remove();
      statusSub.remove();
      native.stop();
    };
    // sentAt: "Yeni kod iste" sonrası dinleme yeniden başlar.
  }, [active, sentAt]);
}
