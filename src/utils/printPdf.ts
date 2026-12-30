import * as Print from "expo-print";

/** Olağan bir PDF bundan çok daha kısa sürede biter. */
const RETRY_AFTER_MS = 5000;
const MAX_ATTEMPTS = 3;
const GIVE_UP_AFTER_MS = 40_000;

/**
 * `Print.printToFileAsync`, ama cevapsız kalmaz. expo-print (56) çizim sürerken
 * görünmez WebView'ını tutmuyor; Android o sırada bellek temizlerse WebView
 * silinir ve istek ne biter ne hata verir (çoğunlukla açılıştan sonraki ilk
 * PDF'te). Geciken istek yeniden denenir; hangisi önce biterse o kullanılır.
 */
export function printToPdf(options: Print.FilePrintOptions): Promise<Print.FilePrintResult> {
  return new Promise((resolve, reject) => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stopWaiting = () => timers.forEach(clearTimeout);
    const attempt = () => {
      Print.printToFileAsync(options).then(resolve, reject).finally(stopWaiting);
    };

    for (let n = 1; n < MAX_ATTEMPTS; n += 1) timers.push(setTimeout(attempt, n * RETRY_AFTER_MS));
    timers.push(setTimeout(() => reject(new Error("PDF hazırlanamadı. Lütfen tekrar deneyin.")), GIVE_UP_AFTER_MS));
    attempt();
  });
}
