import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

// Eklenti olmadan dayjs "05-03-2025"i 3 Mayıs okur.
dayjs.extend(customParseFormat);

/** Gün-ay-yıl ya da yıl-ay-gün; ayraç / . - olabilir. Geçersiz tarihte null. */
function parsePlainDate(dateText: string): number | null {
  const text = String(dateText ?? "");
  const dmy = /^(\d{2})[/.-](\d{2})[/.-](\d{4})$/.exec(text);
  const ymd = dmy ? null : /^(\d{4})[/-](\d{2})[/-](\d{2})$/.exec(text);
  const parts = dmy ? [dmy[3], dmy[2], dmy[1]] : ymd ? ymd.slice(1) : null;
  if (!parts) return null;
  const [year, month, day] = parts.map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date.getTime() : null;
}

export function parseDocumentDate(dateText: string) {
  // GİB'in bilinen biçimleri: dayjs biçimleri tek tek denediği için yavaş.
  const plain = parsePlainDate(dateText);
  if (plain !== null) return plain;

  const formats = [
    "DD/MM/YYYY",
    "DD.MM.YYYY",
    "YYYY-MM-DD",
    "YYYY/MM/DD",
    "DD-MM-YYYY",
  ];

  for (const format of formats) {
    const parsed = dayjs(dateText, format, true);
    if (parsed.isValid()) {
      return parsed.valueOf();
    }
  }

  const fallback = dayjs(dateText);
  return fallback.isValid() ? fallback.valueOf() : 0;
}

export function formatDateForGib(date: Date) {
  return dayjs(date).format("DD/MM/YYYY");
}
