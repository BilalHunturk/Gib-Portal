// Ay "YYYY-AA", gün "YYYY-AA-GG". Haftanın günü 0 = Pazartesi … 6 = Pazar.

const pad = (n: number) => String(n).padStart(2, "0");

export const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];
const MONTHS_ACCUSATIVE = ["ı", "ı", "ı", "ı", "ı", "ı", "u", "u", "ü", "i", "ı", "ı"];
export const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const WEEKDAYS_SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function toDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Günün öğleni; yaz saati geçişinde gün kaymasın. */
export function fromDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(day: string, n: number): string {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0, 12).getDate(); // sonraki ayın 0. günü
}

export const weekdayOf = (day: string) => (fromDay(day).getDay() + 6) % 7;

export function weekOf(day: string): string[] {
  const monday = addDays(day, -weekdayOf(day));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export const isWorkDay = (day: string, offDays: readonly number[]) => !offDays.includes(weekdayOf(day));

/** Ayın aynı günü; ay daha kısaysa son günü. */
export function sameDayInMonth(day: string, month: string): string {
  return `${month}-${pad(Math.min(Number(day.slice(8, 10)), daysInMonth(month)))}`;
}

/** Ay içindeki en yakın iş günü; eşitlikte sonraki. Hiç iş günü yoksa gün değişmez. */
export function nearestWorkDay(day: string, offDays: readonly number[]): string {
  const month = monthOf(day);
  for (let d = 0; d <= 31; d++) {
    for (const candidate of [addDays(day, d), addDays(day, -d)]) {
      if (monthOf(candidate) === month && isWorkDay(candidate, offDays)) return candidate;
    }
  }
  return day;
}

/** Sonraki ilk iş günü; bütün günler kapalıysa ertesi gün. */
export function nextWorkDay(day: string, offDays: readonly number[]): string {
  for (let d = 1; d <= 7; d++) {
    const next = addDays(day, d);
    if (isWorkDay(next, offDays)) return next;
  }
  return addDays(day, 1);
}

const monthIndex = (month: string) => Number(month.slice(5, 7)) - 1;
export const monthName = (month: string) => MONTHS[monthIndex(month)];
/** "Ocak'ı" */
export const monthAccusative = (month: string) => `${monthName(month)}'${MONTHS_ACCUSATIVE[monthIndex(month)]}`;
/** "23 Aralık" */
export const dayLabel = (day: string) => `${Number(day.slice(8, 10))} ${monthName(monthOf(day))}`;
/** "23 Aralık Çarşamba" */
export const longDayLabel = (day: string) => `${dayLabel(day)} ${WEEKDAYS[weekdayOf(day)]}`;
