import { trLower } from "../../utils/trText";

/**
 * GİB silme ve iptal isteğine düz bir cümleyle cevap veriyor; olumsuz cevap da
 * hata alanı olmadan gelebiliyor. Cümleler belgelenmediği için yalnızca açık
 * olanlar kabul edilir; anlaşılmayan başarı sayılmaz.
 */
export type ReplyVerdict =
  | "accepted"
  | "refused"
  /** Aynı belge için daha önce iptal talebi oluşturulmuş. */
  | "already"
  | "unclear";

const FOLD: Record<string, string> = { ı: "i", ş: "s", ğ: "g", ç: "c", ö: "o", ü: "u", â: "a", î: "i", û: "u" };

function fold(text: string): string {
  return trLower(text).replace(/[ışğçöüâîû]/g, (ch) => FOLD[ch]);
}

/** "0 fatura silindi", "Başarılı: 0", "1 hatalı": sayı işlemin olmadığını söylüyor. */
const NOTHING_DONE = [
  /(^|\D)0\s*(adet|tane|fatura|belge|taslak|kayit|basarili|silin)/,
  /(basarili|silinen|silindi)\s*:?\s*0\b/,
  /(^|\D)[1-9]\d*\s*(adet\s*)?(hatali|basarisiz)/,
  /(hatali|basarisiz)\s*:\s*[1-9]/,
];

/** Bitmiş olumsuz fiil: silinemedi, oluşturulmamıştır, reddedildi. */
const FAILED = /m[ae](di|mis(tir)?)\b|reddedil(di|mis(tir)?)\b|basarisiz/;

/** Diğer olumsuzlar: yapılamaz, mümkün değildir, bulunmamaktadır, süre geçmiştir. */
const NEGATIVE =
  /m[ae]z(\b|sin)|m[ae](makta|mekte)|m[iu]yor|degil|\b(hata|yok|yoktur|gecersiz)\b|\bsure\w*\s+(gec|dol|asil)(ti|di|du|mis|mus)/;

/** Fiil cümleyi bitirmeli; "iletildiğinden", "silinmiş belge" gibi yan cümleler sayılmaz. */
const END = `(?=\\s*([,"'():]|$))`;
const DELETED = new RegExp(`(silin(di|mis(tir)?)|basarili(dir)?)${END}|basariyla`);
const REQUESTED = new RegExp(
  `((iletil|gonderil|kaydedil|kabul edil|alin)(di|mis(tir)?)|olusturul(du|mus(tur)?))${END}`
);
const SUCCEEDED = new RegExp(
  `basarili(dir)?${END}|basariyla (tamamlan|gerceklestiril|yapil|alin|olusturul)(di|du|mis(tir)?|mus(tur)?)${END}`
);
const EXISTS = /(olusturul|iletil|gonderil)(du|di|mus|mis)|bulunmakta|mevcut|\bvar/;

const nothingDone = (s: string) => NOTHING_DONE.some((re) => re.test(s)) || FAILED.test(s);

function sentencesOf(text: string): string[] {
  return fold(text)
    .split(/[.!?;]+(?=\s|$)|\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Taslak silme cevabı. Asıl kanıt belgenin listedeki hali; bu yalnız ilk süzgeçtir. */
export function readDeleteReply(text: string): ReplyVerdict {
  const sentences = sentencesOf(text);
  const negative = sentences.some((s) => nothingDone(s) || NEGATIVE.test(s));
  const positive = sentences.some((s) => DELETED.test(s) && !nothingDone(s));
  if (positive === negative) return "unclear";
  return positive ? "accepted" : "refused";
}

/** İptal talebinden söz eden cümle ("itiraz talebi" değil). */
const aboutRequest = (s: string) => /\btale[pb]/.test(s) && !/itiraz/.test(s);

/**
 * İptal talebi cevabı. Listeden kesin doğrulanamadığı için yalnızca talebin
 * oluştuğunu açıkça söyleyen cümle kabul sayılır; başka bir cümle işlemin
 * olmadığını söylüyorsa sayılmaz. Alıcının ne yapabileceğini anlatan cümleler
 * ("alıcı onaylamazsa…") sonucu değiştirmez.
 */
export function readCancelReply(text: string): ReplyVerdict {
  const sentences = sentencesOf(text);
  const clean = (s: string) => !nothingDone(s) && !NEGATIVE.test(s);

  const already = sentences.some((s) => clean(s) && aboutRequest(s) && /daha once|zaten/.test(s) && EXISTS.test(s));
  const accepted = sentences.some(
    (s) =>
      clean(s) &&
      !/daha once|zaten/.test(s) &&
      ((aboutRequest(s) && REQUESTED.test(s)) || (SUCCEEDED.test(s) && !/itiraz/.test(s)))
  );
  const refused = sentences.some(
    (s) => nothingDone(s) || (NEGATIVE.test(s) && !/\balici|karsi taraf/.test(s)) || (/zaten|daha once/.test(s) && !aboutRequest(s))
  );

  if (accepted || already) return refused ? "unclear" : accepted ? "accepted" : "already";
  return refused || sentences.some((s) => NEGATIVE.test(s)) ? "refused" : "unclear";
}
