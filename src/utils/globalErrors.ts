import { Alert } from "react-native";

type Handler = (error: any, isFatal?: boolean) => void;
type ErrorUtilsType = { setGlobalHandler: (handler: Handler) => void };

const MIN_GAP_MS = 10_000;

/**
 * Yayın sürümünde ekran çizimi dışındaki beklenmeyen hatalar uygulamayı
 * kapatıyordu. Bunun yerine kullanıcıya söylenir ve uygulama açık kalır.
 * Geliştirirken React Native'in kendi hata ekranı kalır.
 */
export function installGlobalErrorHandler(): void {
  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsType }).ErrorUtils;
  if (__DEV__ || !errorUtils) return;

  let lastShown = 0;
  errorUtils.setGlobalHandler((error, isFatal) => {
    console.warn("beklenmeyen hata", error?.message ?? error);
    if (!isFatal || Date.now() - lastShown < MIN_GAP_MS) return;
    lastShown = Date.now();
    Alert.alert(
      "Bir Sorun Oldu",
      `Son işlem tamamlanmamış olabilir; yeniden denemeden önce sonucunu kontrol edin.\n\nAyrıntı: ${error?.message ?? error}`
    );
  });
}
