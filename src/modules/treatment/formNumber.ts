const FORM_NO = /^(\d{4})-(\d{4,})$/;

/**
 * Yılın bir sonraki form numarası (YYYY-NNNN). İptal edilen formların
 * numaraları da dolu sayılır; boşluklar asla yeniden kullanılmaz.
 */
export function nextFormNumber(year: number, existing: string[]): string {
  let max = 0;

  for (const value of existing) {
    const match = FORM_NO.exec(value ?? "");
    if (match && Number(match[1]) === year) {
      max = Math.max(max, Number(match[2]));
    }
  }

  return `${year}-${String(max + 1).padStart(4, "0")}`;
}
