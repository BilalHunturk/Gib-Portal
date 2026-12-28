import dayjs from "dayjs";

import { GibDocument, isApprovedStatus, isCancelledOrDeletedStatus } from "../../models/gibDocument";
import { parseDocumentDate } from "../../screens/invoice-list/domain/invoiceListDate";
import type { Firm, FirmInvoice, FirmRecord, ScanWeek } from "./firm.types";
import { trNormalize } from "../../utils/trText";

const DAY = "YYYY-MM-DD";
/** Alıcının kimliği yazılmadan kesilen faturalarda kullanılan numara. */
const ANONYMOUS = "11111111111";
const RECENT_DAYS = 365;
const REFRESH_DAYS = 35;

const digits = (value: string) => String(value ?? "").replace(/\D/g, "");

function lowerTr(value: string): string {
  return trNormalize(value);
}

/** Arama için: küçük harf, Türkçe harfler sadeleşmiş ("İlkadım" → "ilkadim"). */
export function fold(value: string): string {
  return lowerTr(value)
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Tek bir alıcıya ait numara mı? Kimliksiz alıcıların ortak numarası sayılmaz. */
export function hasRealNumber(vknTckn: string): boolean {
  const no = digits(vknTckn);
  return Boolean(no) && no !== ANONYMOUS;
}

/** Aynı numara aynı firmadır; kimliksiz alıcılar ada göre ayrılır. */
export function firmIdOf(vknTckn: string, ad: string): string {
  return hasRealNumber(vknTckn) ? `vkn:${digits(vknTckn)}` : `ad:${lowerTr(ad)}`;
}

export function toFirmInvoice(
  doc: GibDocument,
  weekStart: string,
  cancelled: ReadonlySet<string>
): FirmInvoice | null {
  if (!doc.ettn) return null;
  const time = parseDocumentDate(doc.tarih);
  const ad = doc.alici.replace(/\s+/g, " ").trim();
  return {
    ettn: doc.ettn,
    belgeNo: doc.belgeNo,
    firmId: firmIdOf(doc.aliciVknTckn, ad),
    ad,
    vknTckn: digits(doc.aliciVknTckn),
    tarih: time ? dayjs(time).format(DAY) : weekStart,
    tutar: doc.tutar,
    sayilir:
      isApprovedStatus(doc.onayDurumu) && !isCancelledOrDeletedStatus(doc.onayDurumu) && !cancelled.has(doc.ettn),
  };
}

/** Son bir yılda faturası olan ya da elle eklenmiş (faturasız) firma. */
export function isRecent(firm: Pick<Firm, "sonFatura">, today: string): boolean {
  if (!firm.sonFatura) return true;
  return firm.sonFatura >= dayjs(today).subtract(RECENT_DAYS, "day").format(DAY);
}

/** Aramada bakılan metin; her tuşta yeniden hazırlanmasın diye ayrıdır. */
export type SearchText = { text: string; phone: string };

export function searchTextOf({ firm, addresses }: FirmRecord): SearchText {
  return {
    text: fold([firm.ad, firm.vknTckn, ...addresses.flatMap((a) => [a.adres, a.ilce, a.sehir])].join(" ")),
    phone: digits(firm.telefon),
  };
}

export const matchesFirm = (record: FirmRecord, query: string) => matchesText(searchTextOf(record), query);

/** Sorgudaki her kelime ad, numara, telefon ya da adreste geçmeli. */
export function matchesText({ text, phone }: SearchText, query: string): boolean {
  const asNumber = digits(query);
  if (asNumber && /^[\d\s+()-]+$/.test(query) && phone.includes(asNumber.replace(/^0/, ""))) {
    return true;
  }
  return fold(query).split(" ").every((word) => text.includes(word));
}

/**
 * Bugünden `years` yıl geriye haftalar, yeniden eskiye. Haftalar pazartesiye
 * hizalıdır; yarım kalan aktarım başka gün sürdürülünce aynı haftalar tanınır.
 */
export function scanWeeks(today: string, years: number): ScanWeek[] {
  const last = dayjs(today);
  const first = last.subtract(years, "year").format(DAY);
  let monday = last.subtract((last.day() + 6) % 7, "day");
  const weeks: ScanWeek[] = [{ start: monday.format(DAY), end: today }];
  while (monday.format(DAY) > first) {
    monday = monday.subtract(7, "day");
    weeks.push({ start: monday.format(DAY), end: monday.add(6, "day").format(DAY) });
  }
  return weeks;
}

/** Yenilemede taranan haftalar: sonradan onaylanan taslaklar için son 35 gün. */
export function refreshWeeks(today: string): ScanWeek[] {
  const from = dayjs(today).subtract(REFRESH_DAYS - 1, "day").format(DAY);
  return scanWeeks(today, 1).filter((week) => week.end >= from);
}
