/**
 * Her faturanın notuna, tutarın yazıyla gösteriminin altına eklenen banka
 * bilgileri. Kullanıcı uygulamadan bir kez girer; değiştirene kadar aynı kalır.
 */
export type BankInfo = {
  iban: string;
  hesapSahibi: string;
  banka: string;
};

export const EMPTY_BANK_INFO: BankInfo = { iban: "", hesapSahibi: "", banka: "" };

/** Nottaki satır etiketleri; "Tekrar Kes" bunlarla eski satırları ayıklar. */
const LABELS = {
  iban: "IBAN",
  hesapSahibi: "Hesap Sahibi",
  banka: "Banka",
} as const;

export function normalizeIban(raw: string): string {
  return String(raw ?? "")
    .replace(/\s+/g, "")
    .toLocaleUpperCase("en-US");
}

/** "TR120006..." → "TR12 0006 ..." (okunaklı, 4'lü gruplar). */
export function formatIban(raw: string): string {
  return normalizeIban(raw).replace(/(.{4})(?=.)/g, "$1 ");
}

/** Boşsa null; doğruysa null; hatalıysa kullanıcıya gösterilecek mesaj. */
export function validateIban(raw: string): string | null {
  const iban = normalizeIban(raw);
  if (!iban) {
    return null;
  }
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) {
    return "IBAN yalnızca harf ve rakamdan oluşmalı, ülke koduyla (TR) başlamalı.";
  }
  if (iban.startsWith("TR") && iban.length !== 26) {
    return `Türkiye IBAN'ı 26 karakterdir (şu an ${iban.length}).`;
  }
  if (iban.length < 15 || iban.length > 34) {
    return "IBAN uzunluğu geçersiz.";
  }
  // ISO 13616 mod-97 kontrolü: ilk 4 karakter sona alınır, harfler sayıya çevrilir.
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const digits = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of digits) {
      remainder = (remainder * 10 + Number(d)) % 97;
    }
  }
  if (remainder !== 1) {
    return "IBAN hatalı görünüyor (kontrol hanesi tutmuyor). Lütfen rakamları kontrol edin.";
  }
  return null;
}

export function cleanBankInfo(info: Partial<BankInfo> | null | undefined): BankInfo {
  return {
    iban: normalizeIban(info?.iban ?? ""),
    hesapSahibi: String(info?.hesapSahibi ?? "").replace(/\s+/g, " ").trim(),
    banka: String(info?.banka ?? "").replace(/\s+/g, " ").trim(),
  };
}

export function hasBankInfo(info: Partial<BankInfo> | null | undefined): boolean {
  const c = cleanBankInfo(info);
  return Boolean(c.iban || c.hesapSahibi || c.banka);
}

/** Nota eklenecek satırlar (sırasıyla IBAN, hesap sahibi, banka); boş alan atlanır. */
export function bankInfoLines(info: Partial<BankInfo> | null | undefined): string[] {
  const c = cleanBankInfo(info);
  const lines: string[] = [];
  if (c.iban) lines.push(`${LABELS.iban}: ${formatIban(c.iban)}`);
  if (c.hesapSahibi) lines.push(`${LABELS.hesapSahibi}: ${c.hesapSahibi}`);
  if (c.banka) lines.push(`${LABELS.banka}: ${c.banka}`);
  return lines;
}

const LINE_PATTERN = new RegExp(
  `^(${Object.values(LABELS).join("|")})\\s*:`,
  "i"
);

/** Uygulamanın eklediği bir banka satırı mı? */
export function isBankInfoLine(line: string): boolean {
  return LINE_PATTERN.test(line.trim().replace(/İ/g, "I"));
}
