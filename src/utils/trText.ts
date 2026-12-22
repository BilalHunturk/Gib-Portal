/**
 * Türkçe büyük/küçük harf çevirisi.
 *
 * `toLocaleLowerCase("tr-TR")` Hermes'te (Android) çağrı başına ~3 ms sürüyor;
 * liste ve aramalarda ekranı saniyelerce donduruyordu. Bunlar aynı sonucu
 * binlerce kat hızlı verir. Uygulamada locale'li çeviri kullanılmaz (testi var).
 */
export function trLower(value: string): string {
  return value.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase();
}

export function trUpper(value: string): string {
  return value.replace(/i/g, "İ").toUpperCase();
}

/** Arama ve karşılaştırma için: küçük harf, tek boşluk, kırpılmış. */
export function trNormalize(value: unknown): string {
  return trLower(String(value ?? "")).replace(/\s+/g, " ").trim();
}
