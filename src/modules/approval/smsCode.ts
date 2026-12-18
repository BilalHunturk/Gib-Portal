const MAX_CODE_LENGTH = 12;

/**
 * Panodan gelen metinden GİB SMS onay kodunu çıkarır.
 *
 * Samsung bildirimindeki "Kodu kopyala" yalnızca kodu kopyalar; kullanıcı
 * SMS'in tamamını da kopyalamış olabilir. Kod harf içerebildiği için büyük/
 * küçük harf korunur. Kod bulunamazsa null döner.
 */
export function extractSmsCode(text: string): string | null {
  const trimmed = (text ?? "").trim();

  if (!trimmed) {
    return null;
  }

  if (!/\s/.test(trimmed) && trimmed.length <= MAX_CODE_LENGTH) {
    return trimmed;
  }

  const afterColon = trimmed.match(/:\s*([A-Za-z0-9]{4,12})\b/);
  if (afterColon) {
    return afterColon[1];
  }

  const withDigit = trimmed
    .split(/\s+/)
    .find((word) => /^[A-Za-z0-9]{4,12}$/.test(word) && /\d/.test(word));

  return withDigit ?? null;
}

/**
 * GİB e-Arşiv onay SMS'i mi? Gönderen "GIB" harfli bir ad olduğu için
 * numaraya göre süzülemiyor; metne bakılır. Örnek (2026-12):
 * "EARSIV FATURA(INTERAKTIF) ONAYI ICIN SMS SIFRENIZ: 4DFMPP B003"
 */
export function isGibApprovalSms(text: string): boolean {
  const normalized = (text ?? "").replace(/\s+/g, " ").toLocaleUpperCase("en-US");
  return /SIFRENIZ\s*:/.test(normalized) && /EARSIV|FATURA/.test(normalized);
}
