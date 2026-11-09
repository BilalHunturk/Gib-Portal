/**
 * Kullanıcının yazdığı sayıyı Türkçe yazım kurallarına göre okur.
 * Geçersizse null döner.
 *
 *   "1250"       -> 1250
 *   "1.250"      -> 1250      (nokta binlik ayırıcı: üçlü gruplar)
 *   "1.250,50"   -> 1250.5
 *   "12,5"       -> 12.5
 *   "12.5"       -> 12.5      (üçlü grup değilse nokta ondalık sayılır)
 *   "1.000.000"  -> 1000000
 *   "₺ 99,90"    -> 99.9
 */
export function parseTrNumber(input: string | null | undefined): number | null {
  let text = String(input ?? "")
    .replace(/[₺\s]/g, "")
    .replace(/TL$/i, "");

  if (!text) {
    return null;
  }

  if (text.includes(",")) {
    if ((text.match(/,/g) ?? []).length > 1) {
      return null;
    }
    // Virgül ondalık; noktalar binlik ayırıcıdır ve doğru gruplanmış olmalı.
    const [integerPart, decimalPart] = text.split(",");
    if (integerPart.includes(".") && !/^-?\d{1,3}(\.\d{3})+$/.test(integerPart)) {
      return null;
    }
    text = `${integerPart.replace(/\./g, "")}.${decimalPart}`;
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) {
    // "1.250", "12.500.000": Türkçede binlik ayırıcı.
    text = text.replace(/\./g, "");
  }

  if (!/^-?\d+(\.\d+)?$/.test(text) && !/^-?\d+\.$/.test(text)) {
    return null;
  }

  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Ekranda gösterim: 1250.5 -> "1.250,50" */
export function formatTrMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round((Math.abs(safe) + Number.EPSILON) * 100) / 100;
  const [integerPart, decimalPart] = rounded.toFixed(2).split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = safe < 0 && rounded > 0 ? "-" : "";

  return `${sign}${grouped},${decimalPart}`;
}
